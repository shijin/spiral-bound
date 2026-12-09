-- Spiral Bound review service. Paste this whole file into the Supabase SQL
-- editor once. Running it again is safe: it only adds what is missing.
--
-- What it stores: shared snapshots and comments, nothing else. Both arrive
-- already locked in the writer's browser, with a key that lives only in the
-- share link and never reaches this server. The server can check a passcode
-- and delete things, but it cannot read a script or a comment.
--
-- The tables sit in their own schema, which the public API does not expose.
-- The browser can only call the five functions at the bottom, and each one
-- checks the passcode or the owner token itself.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists review;
revoke all on schema review from public, anon, authenticated;

create table if not exists review.shares (
  id text primary key,
  passcode_hash text not null,
  -- sha256 of a random 32 byte token kept in the writer's project file.
  -- It is the only thing that can delete a share before it expires.
  owner_hash text not null,
  payload text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- Wrong passcodes in the current window. Six digits is a small space, so a
  -- share locks for 15 minutes after 10 misses.
  misses int not null default 0,
  miss_window timestamptz not null default now()
);

create table if not exists review.comments (
  id text primary key,
  share_id text not null references review.shares(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists comments_share_idx on review.comments (share_id, created_at);

revoke all on all tables in schema review from public, anon, authenticated;

-- Expired shares are removed by every call, so nothing outlives its date
-- even if the daily cleanup below is not available.
create or replace function review.purge_expired() returns void
language sql security definer set search_path = '' as $$
  delete from review.shares where expires_at < now();
$$;

-- Returns true when the passcode is right. Counts misses and refuses while
-- the share is locked, so guessing all million codes is not practical.
create or replace function review.passcode_ok(p_id text, p_passcode text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s review.shares;
begin
  select * into s from review.shares where id = p_id for update;
  if not found then return false; end if;
  if s.miss_window < now() - interval '15 minutes' then
    update review.shares set misses = 0, miss_window = now() where id = p_id;
    s.misses := 0;
  end if;
  if s.misses >= 10 then return false; end if;
  if s.passcode_hash = extensions.crypt(p_passcode, s.passcode_hash) then return true; end if;
  update review.shares set misses = misses + 1 where id = p_id;
  return false;
end $$;

create or replace function public.review_create_share(
  p_passcode text, p_owner_token text, p_payload text, p_days int
) returns json
language plpgsql security definer set search_path = '' as $$
declare new_id text; expires timestamptz;
begin
  perform review.purge_expired();
  if p_days not in (30, 60, 90) then return json_build_object('error', 'bad-days'); end if;
  if p_passcode !~ '^[0-9]{6}$' then return json_build_object('error', 'bad-passcode'); end if;
  if length(p_owner_token) < 40 then return json_build_object('error', 'bad-token'); end if;
  -- About 4 MB. A long feature script locked and packed is well under 1 MB.
  if length(p_payload) > 4000000 then return json_build_object('error', 'too-large'); end if;
  new_id := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_');
  expires := now() + make_interval(days => p_days);
  insert into review.shares (id, passcode_hash, owner_hash, payload, expires_at)
  values (new_id, extensions.crypt(p_passcode, extensions.gen_salt('bf', 8)),
          encode(extensions.digest(p_owner_token, 'sha256'), 'hex'), p_payload, expires);
  return json_build_object('id', new_id, 'expiresAt', expires);
end $$;

create or replace function public.review_open_share(p_id text, p_passcode text) returns json
language plpgsql security definer set search_path = '' as $$
declare s review.shares;
begin
  perform review.purge_expired();
  if not review.passcode_ok(p_id, p_passcode) then return json_build_object('error', 'no-access'); end if;
  select * into s from review.shares where id = p_id;
  return json_build_object('payload', s.payload, 'createdAt', s.created_at, 'expiresAt', s.expires_at);
end $$;

create or replace function public.review_add_comment(p_id text, p_passcode text, p_body text) returns json
language plpgsql security definer set search_path = '' as $$
declare new_id text; n int;
begin
  perform review.purge_expired();
  if not review.passcode_ok(p_id, p_passcode) then return json_build_object('error', 'no-access'); end if;
  if length(p_body) > 20000 then return json_build_object('error', 'too-large'); end if;
  select count(*) into n from review.comments where share_id = p_id;
  if n >= 3000 then return json_build_object('error', 'too-many'); end if;
  new_id := translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_');
  insert into review.comments (id, share_id, body) values (new_id, p_id, p_body);
  return json_build_object('id', new_id);
end $$;

-- Readers pass the passcode; the writer passes the owner token instead, so
-- "Check for comments" never counts as a wrong passcode.
create or replace function public.review_list_comments(p_id text, p_passcode text, p_owner_token text) returns json
language plpgsql security definer set search_path = '' as $$
declare allowed boolean := false;
begin
  perform review.purge_expired();
  if p_owner_token is not null then
    allowed := exists (select 1 from review.shares where id = p_id
      and owner_hash = encode(extensions.digest(p_owner_token, 'sha256'), 'hex'));
  elsif p_passcode is not null then
    allowed := review.passcode_ok(p_id, p_passcode);
  end if;
  if not allowed then
    if not exists (select 1 from review.shares where id = p_id) then
      return json_build_object('error', 'gone');
    end if;
    return json_build_object('error', 'no-access');
  end if;
  return json_build_object('comments', coalesce((
    select json_agg(json_build_object('id', id, 'body', body, 'createdAt', created_at) order by created_at)
    from review.comments where share_id = p_id), '[]'::json));
end $$;

-- A real delete: the snapshot and every comment on it are gone.
create or replace function public.review_delete_share(p_id text, p_owner_token text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  delete from review.shares where id = p_id
    and owner_hash = encode(extensions.digest(p_owner_token, 'sha256'), 'hex');
  if found then return json_build_object('deleted', true); end if;
  if exists (select 1 from review.shares where id = p_id) then
    return json_build_object('error', 'no-access');
  end if;
  return json_build_object('deleted', true);
end $$;

revoke all on function review.purge_expired() from public, anon, authenticated;
revoke all on function review.passcode_ok(text, text) from public, anon, authenticated;
revoke all on function public.review_create_share(text, text, text, int) from public;
revoke all on function public.review_open_share(text, text) from public;
revoke all on function public.review_add_comment(text, text, text) from public;
revoke all on function public.review_list_comments(text, text, text) from public;
revoke all on function public.review_delete_share(text, text) from public;
grant execute on function public.review_create_share(text, text, text, int) to anon, authenticated;
grant execute on function public.review_open_share(text, text) to anon, authenticated;
grant execute on function public.review_add_comment(text, text, text) to anon, authenticated;
grant execute on function public.review_list_comments(text, text, text) to anon, authenticated;
grant execute on function public.review_delete_share(text, text) to anon, authenticated;

-- Daily cleanup, so an expired share is deleted even if nobody calls in.
create extension if not exists pg_cron;
select cron.unschedule('review-purge') where exists (select 1 from cron.job where jobname = 'review-purge');
select cron.schedule('review-purge', '17 3 * * *', 'select review.purge_expired()');

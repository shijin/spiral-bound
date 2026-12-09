import { REVIEW_KEY, REVIEW_URL, type ShareDays } from "../../config/review";
import { err, ok, type Result } from "../../core/result";

// The only code that talks to the review service. Plain fetch rather than the
// Supabase library: five calls do not justify a large download for every
// writer, most of whom may never share.

export type ReviewError =
  | "not-set-up" // built without a review address
  | "offline" // the request never reached the service
  | "no-access" // wrong passcode, too many tries, or not the owner
  | "gone" // deleted or expired
  | "too-large"
  | "server"; // anything else the service said

export type CreatedShare = { readonly id: string; readonly expiresAt: string };
export type OpenedShare = { readonly payload: string; readonly createdAt: string; readonly expiresAt: string };
export type RemoteComment = { readonly id: string; readonly body: string; readonly createdAt: string };

export function reviewAvailable(): boolean {
  return REVIEW_URL !== "" && REVIEW_KEY !== "";
}

export function createShare(input: {
  passcode: string;
  ownerToken: string;
  payload: string;
  days: ShareDays;
}): Promise<Result<CreatedShare, ReviewError>> {
  return call("review_create_share", {
    p_passcode: input.passcode,
    p_owner_token: input.ownerToken,
    p_payload: input.payload,
    p_days: input.days,
  }, (body) => typeof body.id === "string" && typeof body.expiresAt === "string"
    ? { id: body.id, expiresAt: body.expiresAt }
    : null);
}

export function openShare(id: string, passcode: string): Promise<Result<OpenedShare, ReviewError>> {
  return call("review_open_share", { p_id: id, p_passcode: passcode }, (body) =>
    typeof body.payload === "string" && typeof body.createdAt === "string" && typeof body.expiresAt === "string"
      ? { payload: body.payload, createdAt: body.createdAt, expiresAt: body.expiresAt }
      : null);
}

export function addComment(id: string, passcode: string, body: string): Promise<Result<{ id: string }, ReviewError>> {
  return call("review_add_comment", { p_id: id, p_passcode: passcode, p_body: body }, (b) =>
    typeof b.id === "string" ? { id: b.id } : null);
}

/** Readers pass the passcode, the writer passes the owner token. */
export function listComments(
  id: string,
  who: { passcode: string } | { ownerToken: string },
): Promise<Result<RemoteComment[], ReviewError>> {
  return call("review_list_comments", {
    p_id: id,
    p_passcode: "passcode" in who ? who.passcode : null,
    p_owner_token: "ownerToken" in who ? who.ownerToken : null,
  }, (body) => Array.isArray(body.comments) ? body.comments.filter(isRemoteComment) : null);
}

/** Deletes the snapshot and all its comments. Deleting twice is not an error. */
export function deleteShare(id: string, ownerToken: string): Promise<Result<true, ReviewError>> {
  return call("review_delete_share", { p_id: id, p_owner_token: ownerToken }, (body) =>
    body.deleted === true ? true : null);
}

async function call<T>(
  fn: string,
  args: Record<string, unknown>,
  read: (body: Record<string, unknown>) => T | null,
): Promise<Result<T, ReviewError>> {
  if (!reviewAvailable()) return err("not-set-up");
  let response: Response;
  try {
    response = await fetch(`${REVIEW_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: REVIEW_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
  } catch {
    return err("offline");
  }
  if (response.status === 413) return err("too-large");
  if (!response.ok) return err("server");
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return err("server");
  }
  if (!body || typeof body !== "object") return err("server");
  const record = body as Record<string, unknown>;
  if (typeof record.error === "string") return err(knownError(record.error));
  const value = read(record);
  return value === null ? err("server") : ok(value);
}

function knownError(code: string): ReviewError {
  if (code === "no-access" || code === "gone" || code === "too-large") return code;
  return "server";
}

function isRemoteComment(value: unknown): value is RemoteComment {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return typeof c.id === "string" && typeof c.body === "string" && typeof c.createdAt === "string";
}

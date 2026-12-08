import { useState } from "react";
import {
  CHARACTER_FIELD_GROUPS,
  CHARACTER_ROLES,
  changeCharacter,
  isBlank,
  makeCharacter,
  nameKey,
  type CastMember,
  type Character,
  type CharacterChange,
  type CharacterRole,
} from "./characters";

type Props = {
  characters: readonly Character[];
  /** Everyone who speaks in the script, read when the panel opens. */
  cast: readonly CastMember[];
  readOnly: boolean;
  onChange: (next: Character[]) => void;
  /** Opens the glossary at a term. Left out when no glossary has that term. */
  explain?: { has: (term: string) => boolean; show: (term: string) => void };
};

type Selection = { kind: "profile"; id: string } | { kind: "cast"; key: string } | null;

const ROLE_LABELS: Record<CharacterRole, string> = {
  protagonist: "Protagonist",
  antagonist: "Antagonist",
  supporting: "Supporting",
  satellite: "Satellite",
};

const inputClass =
  "w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body text-text-primary placeholder:text-text-tertiary focus:border-accent focus:outline-none disabled:opacity-60";
const buttonClass =
  "rounded-md border border-border-strong bg-bg px-3 py-1.5 text-label hover:bg-accent-subtle disabled:cursor-not-allowed disabled:opacity-50";

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// Everyone in the story: the people who speak in the script, found from
// their cues, and any profile the writer started by hand. Choosing one opens
// their profile. Typing in an empty profile is what creates it.
export function CharactersPanel({ characters, cast, readOnly, onChange, explain }: Props) {
  const [selection, setSelection] = useState<Selection>(() =>
    cast[0] ? { kind: "cast", key: cast[0].key } : characters[0] ? { kind: "profile", id: characters[0].id } : null,
  );
  const [newName, setNewName] = useState("");

  // Each cast member is matched to the first profile with the same name.
  const profileFor = new Map<string, Character>();
  for (const c of characters) {
    const key = nameKey(c.name);
    if (key && !profileFor.has(key)) profileFor.set(key, c);
  }
  const castKeys = new Set(cast.map((m) => m.key));
  const elsewhere = characters.filter((c) => !castKeys.has(nameKey(c.name)) || profileFor.get(nameKey(c.name)) !== c);

  const selectedProfile =
    selection?.kind === "profile"
      ? (characters.find((c) => c.id === selection.id) ?? null)
      : selection?.kind === "cast"
        ? (profileFor.get(selection.key) ?? null)
        : null;
  const selectedKey = selectedProfile ? nameKey(selectedProfile.name) : selection?.kind === "cast" ? selection.key : null;
  const member = cast.find((m) => m.key === selectedKey) ?? null;
  const shownName = selectedProfile?.name ?? member?.name ?? "";

  const edit = (change: CharacterChange) => {
    if (readOnly) return;
    const now = new Date().toISOString();
    if (selectedProfile) return onChange(changeCharacter(characters, selectedProfile.id, change, now));
    if (!member) return;
    // The first thing typed for someone in the script starts their profile.
    const started = makeCharacter(member.name, now);
    setSelection({ kind: "profile", id: started.id });
    onChange(changeCharacter([...characters, started], started.id, change, now));
  };

  const add = () => {
    const name = newName.trim();
    if (!name || readOnly) return;
    const existing = profileFor.get(nameKey(name));
    if (existing) {
      setSelection({ kind: "profile", id: existing.id });
    } else if (castKeys.has(nameKey(name))) {
      setSelection({ kind: "cast", key: nameKey(name) });
    } else {
      const created = makeCharacter(name, new Date().toISOString());
      onChange([...characters, created]);
      setSelection({ kind: "profile", id: created.id });
    }
    setNewName("");
  };

  const remove = (id: string) => {
    const gone = characters.find((c) => c.id === id);
    onChange(characters.filter((c) => c.id !== id));
    const key = gone ? nameKey(gone.name) : "";
    setSelection(castKeys.has(key) ? { kind: "cast", key } : null);
  };

  const isSelected = (key: string | null, id: string | null) =>
    (id !== null && selectedProfile?.id === id) || (!selectedProfile && key !== null && selectedKey === key);

  return (
    <div className="flex h-full min-h-0 bg-bg-sunken">
      <aside aria-label="Characters" className="flex w-72 shrink-0 flex-col border-r border-border-subtle bg-bg">
        <form
          className="flex gap-2 border-b border-border-subtle p-3"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            aria-label="New character name"
            className={inputClass}
            placeholder="Add a character"
            value={newName}
            disabled={readOnly}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className={buttonClass} disabled={readOnly || !newName.trim()}>
            Add
          </button>
        </form>

        <div className="min-h-0 flex-1 overflow-auto p-2">
          <h2 className="px-2 pt-2 pb-1 text-caption font-semibold tracking-wide text-text-tertiary uppercase">
            In the script
          </h2>
          {cast.length === 0 ? (
            <p className="px-2 pb-2 text-meta text-text-secondary">Nobody speaks yet. Names appear here as you write cues.</p>
          ) : (
            <ul>
              {cast.map((m) => {
                const profile = profileFor.get(m.key);
                return (
                  <li key={m.key}>
                    <ListButton
                      selected={isSelected(m.key, profile?.id ?? null)}
                      name={profile?.name || m.name}
                      detail={`${plural(m.scenes, "scene")} · ${plural(m.speeches, "speech")}`}
                      started={profile ? !isBlank(profile) : false}
                      onClick={() => setSelection(profile ? { kind: "profile", id: profile.id } : { kind: "cast", key: m.key })}
                    />
                  </li>
                );
              })}
            </ul>
          )}

          {elsewhere.length > 0 ? (
            <>
              <h2 className="px-2 pt-4 pb-1 text-caption font-semibold tracking-wide text-text-tertiary uppercase">
                Not in the script yet
              </h2>
              <ul>
                {elsewhere.map((c) => (
                  <li key={c.id}>
                    <ListButton
                      selected={isSelected(null, c.id)}
                      name={c.name || "Unnamed"}
                      detail="No lines yet"
                      started={!isBlank(c)}
                      onClick={() => setSelection({ kind: "profile", id: c.id })}
                    />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </aside>

      <section aria-label="Profile" className="min-w-0 flex-1 overflow-auto">
        {selectedProfile || member ? (
          <div className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
            <header className="flex flex-col gap-3">
              <input
                aria-label="Character name"
                className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-h1 text-text-primary hover:border-border-subtle focus:border-accent focus:outline-none disabled:opacity-60"
                value={shownName}
                disabled={readOnly}
                onChange={(e) => edit({ name: e.target.value })}
              />
              <div className="flex flex-wrap items-center gap-4 px-2 text-meta text-text-secondary">
                <label className="flex items-center gap-2">
                  Role
                  <select
                    className="rounded-md border border-border-strong bg-bg px-2 py-1 text-meta text-text-primary"
                    value={selectedProfile?.role ?? ""}
                    disabled={readOnly}
                    onChange={(e) => edit({ role: (e.target.value || null) as CharacterRole | null })}
                  >
                    <option value="">Not set</option>
                    {CHARACTER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <span data-testid="character-appearances">
                  {member
                    ? `Speaks in ${plural(member.scenes, "scene")}${member.firstScene > 0 ? `, first in scene ${member.firstScene}` : ""}`
                    : "Not in the script yet"}
                </span>
              </div>
            </header>

            {CHARACTER_FIELD_GROUPS.map((group, i) => (
              <fieldset
                key={group.title}
                className={`rounded-xl border p-5 shadow-sm ${i === 0 ? "border-highlight/60 bg-highlight-subtle" : "border-border-subtle bg-bg-elevated"}`}
              >
                <legend className="px-1 text-h4">{group.title}</legend>
                <div className={`grid gap-4 ${i === 0 ? "" : "md:grid-cols-2"}`}>
                  {group.fields.map((field) => (
                    <div key={field.key} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`character-${field.key}`} className="text-label text-text-secondary">
                          {field.label}
                        </label>
                        {field.term && explain?.has(field.term) ? (
                          <button
                            type="button"
                            aria-label={`What is ${field.label}?`}
                            title="Read this term in the glossary"
                            className="grid size-5 place-items-center rounded-full border border-border-strong text-caption text-text-secondary hover:border-accent hover:text-accent"
                            onClick={() => explain.show(field.term!)}
                          >
                            ?
                          </button>
                        ) : null}
                      </div>
                      <textarea
                        id={`character-${field.key}`}
                        className={`${inputClass} min-h-16 resize-y [field-sizing:content]`}
                        placeholder={field.hint}
                        value={selectedProfile?.fields[field.key] ?? ""}
                        disabled={readOnly}
                        onChange={(e) => edit({ field: { key: field.key, value: e.target.value } })}
                      />
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}

            {selectedProfile ? (
              <DeleteProfile key={selectedProfile.id} disabled={readOnly} onConfirm={() => remove(selectedProfile.id)} />
            ) : null}
          </div>
        ) : (
          <p className="p-8 text-body text-text-secondary">
            Add a character, or write a cue in the script, and they will appear here.
          </p>
        )}
      </section>
    </div>
  );
}

function ListButton(props: { selected: boolean; name: string; detail: string; started: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={props.selected ? "true" : undefined}
      className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${props.selected ? "bg-accent-subtle" : "hover:bg-bg-sunken"}`}
      onClick={props.onClick}
    >
      <span
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-full text-label font-semibold ${props.started ? "bg-highlight text-rail" : "bg-bg-sunken text-text-secondary"}`}
      >
        {[...props.name.trim()][0]?.toUpperCase() ?? "?"}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-label text-text-primary">{props.name}</span>
        <span className="truncate text-caption text-text-secondary">
          {props.detail}
          {props.started ? " · profile started" : ""}
        </span>
      </span>
    </button>
  );
}

// Two presses, so a profile full of notes is not lost to a slip of the mouse.
function DeleteProfile({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <div>
        <button type="button" className={buttonClass} disabled={disabled} onClick={() => setAsking(true)}>
          Delete profile
        </button>
      </div>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-body">
      <span>Delete this profile and everything written in it? The script is not changed.</span>
      <button type="button" className={`${buttonClass} border-error text-error`} onClick={onConfirm}>
        Yes, delete
      </button>
      <button type="button" className={buttonClass} onClick={() => setAsking(false)}>
        Keep it
      </button>
    </div>
  );
}

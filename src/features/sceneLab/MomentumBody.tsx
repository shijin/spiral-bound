import { useState } from "react";
import { CloseIcon } from "../../ui/icons";
import { Field } from "./LabFields";
import { ACTIVE_PREFIX, MOMENTUM_WS, type LabField, type SceneLabEntry } from "./sceneLab";

/** What a character's profile says about one of their Ws, to read while answering. */
export type ProfileWs = Readonly<Partial<Record<(typeof MOMENTUM_WS)[number]["key"], string>>>;

export type MomentumProps = {
  sceneId: string;
  entry: SceneLabEntry | undefined;
  readOnly: boolean;
  /** Everyone in the scene: those who speak in it, then those the writer added. As cue names. */
  cast: readonly string[];
  /** Names from the whole script and the Cast profiles, for adding someone with no lines. */
  everyone: readonly string[];
  /** The character's profile, by cue name, when there is one. */
  profileOf: (name: string) => { name: string; ws: ProfileWs } | null;
  onChange: (sceneId: string, name: string, key: string, value: string) => void;
  onExtra: (sceneId: string, name: string, present: boolean) => void;
};

// Character momentum: for each person in the scene, what they bring in,
// which of their Ws are in play, and what they take out.
export function MomentumBody({
  sceneId,
  entry,
  readOnly,
  cast,
  everyone,
  profileOf,
  onChange,
  onExtra,
  fields,
}: MomentumProps & { fields: readonly LabField[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const who = picked && cast.includes(picked) ? picked : (cast[0] ?? null);
  const extras = entry?.extraCast ?? [];
  const addable = everyone.filter((name) => !cast.includes(name));
  const answers = who ? (entry?.momentum?.[who] ?? {}) : {};
  const profile = who ? profileOf(who) : null;
  const shownName = (name: string) => profileOf(name)?.name ?? name;

  return (
    <>
      {cast.length === 0 ? (
        <p className="text-caption text-text-tertiary">
          No one speaks in this scene yet. Add someone who is here without lines, or write a character cue.
        </p>
      ) : (
        <div role="group" aria-label="Characters in this scene" className="flex flex-wrap gap-1.5">
          {cast.map((name) => {
            const on = name === who;
            const started = Object.values(entry?.momentum?.[name] ?? {}).some((v) => v.trim());
            const added = extras.includes(name);
            return (
              <span
                key={name}
                className={
                  "flex items-center rounded-full border text-caption transition-colors " +
                  (on
                    ? "border-accent bg-accent-subtle text-accent"
                    : "border-border-strong text-text-secondary hover:border-accent/60")
                }
              >
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(name)}
                  className="flex items-center gap-1.5 py-1 pr-2.5 pl-1"
                >
                  <span
                    aria-hidden="true"
                    className={
                      "grid size-5 place-items-center rounded-full text-micro font-bold " +
                      (started ? "bg-accent text-on-primary" : "bg-bg-sunken text-text-secondary")
                    }
                  >
                    {name.slice(0, 1)}
                  </span>
                  <span className={on ? "font-semibold" : ""}>{shownName(name)}</span>
                </button>
                {added && !readOnly ? (
                  <button
                    type="button"
                    aria-label={`Take ${shownName(name)} out of this scene`}
                    title="Take out (what you wrote is kept)"
                    onClick={() => onExtra(sceneId, name, false)}
                    className="-ml-1 mr-1 rounded-full p-0.5 opacity-60 hover:opacity-100 [&_svg]:size-3.5"
                  >
                    <CloseIcon />
                  </button>
                ) : null}
              </span>
            );
          })}
        </div>
      )}

      {addable.length > 0 && !readOnly ? (
        <select
          aria-label="Add a character with no lines"
          value=""
          onChange={(e) => {
            if (e.target.value) {
              onExtra(sceneId, e.target.value, true);
              setPicked(e.target.value);
            }
          }}
          className="self-start rounded-lg border border-dashed border-border-strong bg-transparent px-2 py-1 text-caption text-text-secondary hover:border-accent/60"
        >
          <option value="">+ Someone here without lines…</option>
          {addable.map((name) => (
            <option key={name} value={name}>
              {shownName(name)}
            </option>
          ))}
        </select>
      ) : null}

      {who ? (
        <div key={who} className="flex animate-reveal flex-col gap-3">
          <div role="group" aria-label={`Ws in play for ${shownName(who)}`} className="flex flex-col gap-1.5">
            <span className="text-caption text-text-secondary">Which of their Ws are in play here?</span>
            <div className="grid grid-cols-3 gap-1.5">
              {MOMENTUM_WS.map((w) => {
                const key = ACTIVE_PREFIX + w.key;
                const on = answers[key] === "1";
                const note = profile?.ws[w.key]?.trim();
                return (
                  <button
                    key={w.key}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${w.label} in play`}
                    disabled={readOnly}
                    onClick={() => onChange(sceneId, who, key, on ? "" : "1")}
                    className={
                      "flex min-h-16 flex-col items-start gap-0.5 rounded-lg border p-2 text-left transition-colors disabled:opacity-60 " +
                      (on
                        ? "border-accent bg-accent-subtle"
                        : "border-border-subtle bg-bg-sunken hover:border-border-strong")
                    }
                  >
                    <span className={"text-caption font-semibold " + (on ? "text-accent" : "text-text-primary")}>
                      {w.label}
                    </span>
                    <span className="line-clamp-3 text-micro text-text-tertiary" title={note}>
                      {note || "Not in their profile yet"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          {fields.map((field) => (
            <Field
              key={field.key}
              field={field}
              answers={answers}
              readOnly={readOnly}
              onChange={(key, value) => onChange(sceneId, who, key, value)}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

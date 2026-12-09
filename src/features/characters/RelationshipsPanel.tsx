import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { CloseIcon } from "../../ui/icons";
import {
  RELATIONSHIP_LABELS,
  RELATIONSHIP_TYPES,
  addRelationship,
  changeRelationship,
  relationshipCounts,
  removeRelationship,
  turnsInOrder,
  type Person,
  type Relationship,
  type RelationshipChange,
} from "./relationships";

type Props = {
  relationships: readonly Relationship[];
  people: readonly Person[];
  /** The script's scenes, to pin a turn to one. */
  cards: readonly SceneCard[];
  readOnly: boolean;
  onChange: (next: Relationship[]) => void;
};

const fieldClass =
  "w-full rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary transition-colors focus:border-accent focus:outline-none disabled:opacity-60";
const chipClass = (on: boolean) =>
  "rounded-full border px-2.5 py-1 text-caption transition-colors disabled:opacity-60 " +
  (on ? "border-accent bg-accent-subtle text-accent" : "border-border-strong text-text-secondary hover:text-text-primary");

function Avatar({ name, strong, label }: { name: string; strong?: boolean; label?: string }) {
  return (
    <span
      aria-hidden="true"
      className={
        "grid size-7 shrink-0 place-items-center rounded-full text-caption font-bold " +
        (strong ? "bg-accent text-on-primary" : "bg-bg-sunken text-text-secondary")
      }
    >
      {label ?? [...name.trim()][0]?.toUpperCase() ?? "?"}
    </span>
  );
}

// Relationships between characters, as cards: what kind they are, what is
// between the two, what one hides, and the turns that change it, pinned to
// scenes and shown in story order.
export function RelationshipsPanel({ relationships, people, cards, readOnly, onChange }: Props) {
  const [focus, setFocus] = useState<string | null>(null);
  const [pickA, setPickA] = useState("");
  const [pickB, setPickB] = useState("");
  const counts = relationshipCounts(relationships);
  const nameOf = (key: string) => people.find((p) => p.key === key)?.name ?? key;
  const shown = focus ? relationships.filter((r) => r.a === focus || r.b === focus) : relationships;
  const now = () => new Date().toISOString();
  const change = (id: string, c: RelationshipChange) => onChange(changeRelationship(relationships, id, c, now()));

  const add = () => {
    const a = pickA || focus || "";
    const { items } = addRelationship(relationships, a, pickB, now());
    onChange(items);
    setPickB("");
  };
  const firstOf = pickA || focus || "";

  return (
    // At least the height of the window below the bars, so the list's background reaches the bottom.
    <div className="flex h-full min-h-[calc(100vh-10.5rem)]">
      <aside aria-label="Show relationships of" className="flex w-64 shrink-0 flex-col border-r border-border-subtle bg-bg">
        <div className="min-h-0 flex-1 overflow-auto p-2">
          <h2 className="px-2 pt-2 pb-1 text-caption font-semibold tracking-wide text-text-tertiary uppercase">Show relationships of</h2>
          <ul>
            {[{ key: "", name: "Everyone", role: null } as Person, ...people].map((p) => {
              const on = (focus ?? "") === p.key;
              return (
                <li key={p.key || "everyone"}>
                  <button
                    type="button"
                    aria-current={on ? "true" : undefined}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${on ? "bg-accent-subtle" : "hover:bg-bg-sunken"}`}
                    onClick={() => setFocus(p.key || null)}
                  >
                    <Avatar name={p.name} label={p.key ? undefined : "All"} strong={on && p.key !== ""} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-label text-text-primary">{p.name}</span>
                      <span className="truncate text-caption text-text-secondary">
                        {p.key ? `${p.role ? `${p.role} · ` : ""}${counts.get(p.key) ?? 0}` : `${relationships.length} in all`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <form
          aria-label="New relationship"
          className="flex flex-col gap-2 border-t border-border-subtle p-3"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <p className="text-caption font-semibold text-text-secondary">New relationship</p>
          <select
            aria-label="First character"
            className={fieldClass}
            disabled={readOnly}
            value={firstOf}
            onChange={(e) => setPickA(e.target.value)}
          >
            <option value="">Choose a character</option>
            {people.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Second character"
            className={fieldClass}
            disabled={readOnly}
            value={pickB}
            onChange={(e) => setPickB(e.target.value)}
          >
            <option value="">and…</option>
            {people
              .filter((p) => p.key !== firstOf)
              .map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name}
                </option>
              ))}
          </select>
          <button
            type="submit"
            disabled={readOnly || !firstOf || !pickB || firstOf === pickB}
            className="rounded-lg bg-primary px-3 py-2 text-label font-semibold text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            + Add relationship
          </button>
        </form>
      </aside>

      <section aria-label="Relationships" className="min-w-0 flex-1 overflow-auto p-7">
        {shown.length === 0 ? (
          <p className="max-w-lg text-body text-text-secondary">
            {people.length < 2
              ? "Relationships need two characters. Write cues in the script or add characters first."
              : "No relationships yet. Choose two characters at the bottom left to start one."}
          </p>
        ) : (
          <div className="mx-auto flex max-w-5xl flex-col gap-4">
            {shown.map((r) => (
              <RelationshipCard
                key={r.id}
                relationship={r}
                nameOf={nameOf}
                focus={focus}
                cards={cards}
                readOnly={readOnly}
                onChange={(c) => change(r.id, c)}
                onRemove={() => onChange(removeRelationship(relationships, r.id))}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function RelationshipCard(props: {
  relationship: Relationship;
  nameOf: (key: string) => string;
  focus: string | null;
  cards: readonly SceneCard[];
  readOnly: boolean;
  onChange: (change: RelationshipChange) => void;
  onRemove: () => void;
}) {
  const { relationship: r, readOnly, onChange } = props;
  const [ownWord, setOwnWord] = useState("");
  const [asking, setAsking] = useState(false);
  // The focused character is shown first.
  const [first, second] = props.focus === r.b ? [r.b, r.a] : [r.a, r.b];
  const title = `${props.nameOf(first)} and ${props.nameOf(second)}`;
  const known = new Set<string>(RELATIONSHIP_TYPES);
  const ownWords = r.types.filter((t) => !known.has(t));
  const turns = turnsInOrder(
    r.turns,
    props.cards.map((c) => c.id),
  );
  const sceneLabel = (c: SceneCard) => `${c.number ? `${c.number}. ` : ""}${c.heading}${c.page ? ` (p. ${c.page})` : ""}`;

  return (
    <article
      aria-label={title}
      data-testid="relationship"
      className="rounded-2xl border border-border-subtle bg-bg-elevated p-4 shadow-lg shadow-black/10"
    >
      <header className="flex items-center gap-2">
        <Avatar name={props.nameOf(first)} strong />
        <h3 className="text-label font-semibold">{props.nameOf(first)}</h3>
        <span className="text-caption text-text-tertiary">and</span>
        <Avatar name={props.nameOf(second)} />
        <h3 className="flex-1 text-label font-semibold">{props.nameOf(second)}</h3>
        {asking ? (
          <span role="alert" className="flex items-center gap-2 text-caption">
            Remove this relationship and its notes?
            <button type="button" className="rounded-md border border-error px-2 py-1 text-error" onClick={props.onRemove}>
              Yes, remove
            </button>
            <button type="button" className="rounded-md border border-border-strong px-2 py-1" onClick={() => setAsking(false)}>
              Keep it
            </button>
          </span>
        ) : (
          <button
            type="button"
            aria-label={`Remove ${title}`}
            disabled={readOnly}
            className="rounded-md p-1 text-text-tertiary transition-colors hover:bg-bg-sunken hover:text-text-primary disabled:opacity-40"
            onClick={() => setAsking(true)}
          >
            <CloseIcon />
          </button>
        )}
      </header>

      <div role="group" aria-label="Kind of relationship" className="mt-3 flex flex-wrap items-center gap-1.5">
        {RELATIONSHIP_TYPES.map((t) => {
          const on = r.types.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              disabled={readOnly}
              className={chipClass(on)}
              onClick={() => onChange({ type: "toggleType", value: t })}
            >
              {RELATIONSHIP_LABELS[t]}
            </button>
          );
        })}
        {ownWords.map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed="true"
            aria-label={`${w}, your own word. Press to remove`}
            disabled={readOnly}
            className={chipClass(true)}
            onClick={() => onChange({ type: "toggleType", value: w })}
          >
            {w} ×
          </button>
        ))}
        <form
          className="flex"
          onSubmit={(e) => {
            e.preventDefault();
            onChange({ type: "toggleType", value: ownWord });
            setOwnWord("");
          }}
        >
          <input
            aria-label={`Your own word for ${title}`}
            placeholder="+ Own word"
            disabled={readOnly}
            className="w-24 rounded-full border border-dashed border-border-strong bg-transparent px-2.5 py-1 text-caption placeholder:text-text-tertiary focus:w-36 focus:border-accent focus:outline-none"
            value={ownWord}
            onChange={(e) => setOwnWord(e.target.value)}
          />
        </form>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-caption text-text-secondary">
          What is between them
          <textarea
            rows={2}
            disabled={readOnly}
            placeholder="History, feelings, what they need from each other"
            className={`${fieldClass} resize-none [field-sizing:content]`}
            value={r.between}
            onChange={(e) => onChange({ type: "between", text: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1 text-caption text-text-secondary">
          What one hides from the other
          <textarea
            rows={2}
            disabled={readOnly}
            placeholder="Anything one keeps from the other?"
            className={`${fieldClass} resize-none [field-sizing:content]`}
            value={r.hidden}
            onChange={(e) => onChange({ type: "hidden", text: e.target.value })}
          />
        </label>
      </div>

      <p className="mt-3 mb-1 text-caption text-text-secondary">How it changes</p>
      <ol aria-label={`How ${title} changes`} className="flex flex-wrap items-stretch gap-2">
        {turns.map((t, i) => (
          <li key={t.id} data-testid="relationship-turn" className="flex items-center gap-2">
            {i > 0 ? (
              <span aria-hidden="true" className="text-accent">
                →
              </span>
            ) : null}
            <div className="flex w-60 flex-col gap-1.5 rounded-xl border border-border-subtle bg-bg-sunken p-2">
              <div className="flex items-center gap-1">
                <select
                  aria-label="Scene of this turn"
                  disabled={readOnly}
                  className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-caption font-semibold text-accent hover:border-border-subtle focus:border-accent focus:outline-none"
                  value={t.sceneId ?? ""}
                  onChange={(e) => onChange({ type: "turn", turnId: t.id, sceneId: e.target.value || null })}
                >
                  <option value="">No scene yet</option>
                  {props.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {sceneLabel(c)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Remove this turn"
                  disabled={readOnly}
                  className="rounded p-0.5 text-text-tertiary hover:text-text-primary"
                  onClick={() => onChange({ type: "removeTurn", turnId: t.id })}
                >
                  <CloseIcon />
                </button>
              </div>
              <textarea
                aria-label="What changes"
                rows={2}
                disabled={readOnly}
                placeholder="What changes between them here?"
                className="w-full resize-none bg-transparent px-1 text-meta text-text-primary placeholder:text-text-tertiary focus:outline-none [field-sizing:content]"
                value={t.text}
                onChange={(e) => onChange({ type: "turn", turnId: t.id, text: e.target.value })}
              />
            </div>
          </li>
        ))}
        <li className="flex">
          <button
            type="button"
            disabled={readOnly}
            className="min-h-16 w-32 rounded-xl border border-dashed border-border-strong text-caption text-text-tertiary transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
            onClick={() => onChange({ type: "addTurn" })}
          >
            + Add a turn
          </button>
        </li>
      </ol>
    </article>
  );
}

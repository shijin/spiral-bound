import { useEffect, useRef, useState, type DragEvent } from "react";
import type { SceneNumberMode } from "../../core/model/project";
import { PencilIcon } from "../../ui/icons";
import { CARD_COLORS, type CardColor, type SceneMeta } from "./sceneMeta";
import type { SceneCard } from "./sceneList";
import { changeSequence, groupScenes, removeSequence, startSequence, type Sequence } from "./sequences";

export type SceneMetaChange = { synopsis?: string; color?: CardColor | null };

type Props = {
  cards: readonly SceneCard[];
  currentId: string | null;
  onPick: (card: SceneCard) => void;
  meta?: ReadonlyMap<string, SceneMeta>;
  onMetaChange?: (sceneId: string, change: SceneMetaChange) => void;
  /** Moves a scene in front of another, or to the end when beforeId is null. */
  onMove?: (sceneId: string, beforeId: string | null) => void;
  sceneNumbers?: SceneNumberMode;
  onSceneNumbersChange?: (mode: SceneNumberMode) => void;
  readOnly?: boolean;
  sequences?: readonly Sequence[];
  onSequencesChange?: (next: Sequence[]) => void;
  /** A small label for a card, such as the tent peg pinned to it, by heading id. */
  badges?: ReadonlyMap<string, string>;
  /** Which Scene Lab sections the writer has started, by heading id. */
  progress?: ReadonlyMap<string, readonly boolean[]>;
};

const PLACE_STRIPE: Record<SceneCard["place"], string> = {
  int: "bg-scene-int",
  ext: "bg-scene-ext",
  other: "bg-scene-other",
};

// Written out in full so Tailwind finds every class name.
const COLOR_CLASS: Record<CardColor, string> = {
  red: "bg-card-red",
  orange: "bg-card-orange",
  yellow: "bg-card-yellow",
  green: "bg-card-green",
  blue: "bg-card-blue",
  purple: "bg-card-purple",
  pink: "bg-card-pink",
};

const NUMBER_MODES: { mode: SceneNumberMode; label: string }[] = [
  { mode: "off", label: "Off" },
  { mode: "left", label: "Left" },
  { mode: "both", label: "Both sides" },
];

const smallButton =
  "rounded px-2 py-1 text-caption text-rail-text bg-rail-card hover:bg-rail-card-active disabled:cursor-not-allowed disabled:opacity-40";

// The scene list down the left of the script: one card per scene, the one
// being written marked, and a click takes the cursor there. Cards can be
// dragged into a new order, and each can carry a synopsis and a colour.
export function SceneCards({
  cards,
  currentId,
  onPick,
  meta = new Map(),
  onMetaChange,
  onMove,
  sceneNumbers = "off",
  onSceneNumbersChange,
  readOnly = false,
  sequences = [],
  onSequencesChange,
  badges,
  progress,
}: Props) {
  const current = useRef<HTMLButtonElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // While dragging: the card the dragged one would land in front of ("end" for last).
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropBefore, setDropBefore] = useState<string | null>(null);

  // Keep the card being written in view as the cursor moves through the script.
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [currentId]);

  const canMove = Boolean(onMove) && !readOnly;
  const [editingSequence, setEditingSequence] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const groups = groupScenes(cards, sequences);
  const position = new Map(cards.map((c, i) => [c.id, i]));
  const changeSequences = (next: Sequence[]) => {
    if (!readOnly) onSequencesChange?.(next);
  };
  const startHere = (sceneId: string) => {
    const next = startSequence(sequences, sceneId, "New sequence", new Date().toISOString());
    const started = next.find((q) => q.startSceneId === sceneId);
    changeSequences(next);
    setEditingId(null);
    if (started) setEditingSequence(started.id);
  };
  const toggleCollapsed = (id: string) =>
    setCollapsed((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onDragOver = (e: DragEvent, index: number) => {
    if (!dragId) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const lowerHalf = e.clientY > box.top + box.height / 2;
    const target = lowerHalf ? (cards[index + 1]?.id ?? "end") : cards[index]!.id;
    if (target !== dropBefore) setDropBefore(target);
  };
  const finishDrag = () => {
    setDragId(null);
    setDropBefore(null);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    if (dragId && dropBefore) onMove?.(dragId, dropBefore === "end" ? null : dropBefore);
    finishDrag();
  };

  const renderCard = (card: SceneCard, index: number) => {
    const active = card.id === currentId;
    const notes = meta.get(card.id);
    const synopsis = notes?.synopsis?.trim();
    const editing = editingId === card.id;
    return (
      <li
        key={card.id}
        data-testid="scene-card"
        draggable={canMove && !editing}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", card.heading);
          setDragId(card.id);
        }}
        onDragOver={(e) => onDragOver(e, index)}
        onDragEnd={finishDrag}
        className={`group relative ${dragId === card.id ? "opacity-40" : ""}`}
      >
        {dropBefore === card.id ? <DropLine /> : null}
        <button
          ref={active ? current : undefined}
          type="button"
          aria-current={active ? "true" : undefined}
          onClick={() => onPick(card)}
          className={
            "relative flex w-full flex-col gap-1 overflow-hidden rounded-xl border py-2.5 pr-10 pl-4 text-left transition-all duration-200 ease-(--ease-out-soft) " +
            (active
              ? "border-highlight bg-rail-card-active shadow-[0_0_0_3px] shadow-highlight/15"
              : "border-rail-border bg-rail-card hover:-translate-y-px hover:border-rail-muted/40 hover:bg-rail-card-active hover:shadow-lg hover:shadow-black/20")
          }
        >
          <span
            aria-hidden="true"
            className={`absolute inset-y-0 left-0 w-1.5 ${notes?.color ? COLOR_CLASS[notes.color] : PLACE_STRIPE[card.place]}`}
          />
          <span className="flex items-baseline justify-between gap-2 text-caption text-rail-muted">
            <span className={active ? "font-semibold text-highlight" : "font-semibold"}>{card.number}</span>
            {card.page === undefined ? null : <span>p. {card.page}</span>}
          </span>
          <span className="line-clamp-2 text-caption font-semibold">{card.heading}</span>
          {synopsis ? (
            <span data-testid="scene-synopsis" className="line-clamp-3 text-caption text-rail-text">
              {synopsis}
            </span>
          ) : card.summary ? (
            <span className="line-clamp-2 text-caption text-rail-muted">{card.summary}</span>
          ) : null}
          {badges?.get(card.id) ? (
            <span
              data-testid="scene-peg"
              className="mt-1 inline-flex items-center gap-1.5 self-start rounded-full border border-highlight/40 bg-highlight-subtle py-0.5 pr-2 pl-1.5 text-micro font-semibold text-highlight"
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-highlight shadow-[0_0_6px] shadow-highlight" />
              {badges.get(card.id)}
            </span>
          ) : null}
          {progress?.get(card.id)?.some(Boolean) ? <LabDots started={progress.get(card.id)!} /> : null}
        </button>
        {onMetaChange ? (
          <button
            type="button"
            aria-label={`Edit card ${card.number || index + 1}`}
            aria-expanded={editing}
            title="Synopsis, colour and order"
            className={`absolute top-1.5 right-1.5 rounded p-1 text-rail-muted hover:bg-rail-card-active hover:text-rail-text focus:opacity-100 ${editing ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
            onClick={() => setEditingId(editing ? null : card.id)}
          >
            <PencilIcon />
          </button>
        ) : null}
        {editing && onMetaChange ? (
          <CardEditor
            synopsis={notes?.synopsis ?? ""}
            color={notes?.color ?? null}
            readOnly={readOnly}
            canMoveUp={canMove && index > 0}
            canMoveDown={canMove && index < cards.length - 1}
            onChange={(change) => onMetaChange(card.id, change)}
            onMoveUp={() => onMove?.(card.id, cards[index - 1]!.id)}
            onMoveDown={() => onMove?.(card.id, cards[index + 2]?.id ?? null)}
            onDone={() => setEditingId(null)}
            onStartSequence={
              onSequencesChange && !sequences.some((q) => q.startSceneId === card.id)
                ? () => startHere(card.id)
                : undefined
            }
          />
        ) : null}
      </li>
    );
  };

  return (
    <nav aria-label="Scenes" className="flex h-full w-72 flex-col border-r border-rail-border bg-rail-panel text-rail-text">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <h2 className="text-label font-semibold tracking-wide uppercase">
          Scenes <span className="ml-1 font-normal text-rail-muted">{cards.length}</span>
        </h2>
        {onSceneNumbersChange ? (
          <label className="flex items-center gap-1 text-caption text-rail-muted">
            Numbers
            <select
              aria-label="Scene numbers"
              className="rounded border border-rail-border bg-rail-card px-1 py-0.5 text-caption text-rail-text"
              value={sceneNumbers}
              disabled={readOnly}
              onChange={(e) => onSceneNumbersChange(e.target.value as SceneNumberMode)}
            >
              {NUMBER_MODES.map((m) => (
                <option key={m.mode} value={m.mode}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {cards.length === 0 ? (
        <p className="px-4 text-caption text-rail-muted">Scenes appear here as you write scene headings.</p>
      ) : (
        <ol
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-4"
          onDragOver={(e) => {
            if (dragId) e.preventDefault();
          }}
          onDrop={drop}
        >
          {groups.map((group) => {
            const seq = group.sequence;
            const hidden = seq !== null && collapsed.has(seq.id);
            const firstPage = group.cards[0]?.page;
            return [
              seq ? (
                <li key={`seq-${seq.id}`} data-testid="sequence" className="group/seq relative mt-2 first:mt-0">
                  <div className="flex items-center gap-1 rounded-md pr-8">
                    <span
                      aria-hidden="true"
                      className={`h-5 w-1.5 shrink-0 rounded ${seq.color ? COLOR_CLASS[seq.color] : "bg-highlight"}`}
                    />
                    <button
                      type="button"
                      aria-expanded={!hidden}
                      aria-label={`Sequence: ${seq.name || "Untitled sequence"}`}
                      className="flex min-w-0 flex-1 items-baseline gap-2 rounded px-1 py-1 text-left hover:bg-rail-card"
                      onClick={() => toggleCollapsed(seq.id)}
                    >
                      <span aria-hidden="true" className="text-caption text-rail-muted">
                        {hidden ? "▸" : "▾"}
                      </span>
                      <span className="truncate text-caption font-bold tracking-wide text-highlight uppercase">
                        {seq.name || "Untitled sequence"}
                      </span>
                      <span className="ml-auto shrink-0 text-caption text-rail-muted">
                        {group.cards.length} {group.cards.length === 1 ? "scene" : "scenes"}
                        {firstPage === undefined ? "" : ` · p. ${firstPage}`}
                      </span>
                    </button>
                  </div>
                  {onSequencesChange ? (
                    <button
                      type="button"
                      aria-label={`Edit sequence ${seq.name || "Untitled sequence"}`}
                      aria-expanded={editingSequence === seq.id}
                      className={`absolute top-0.5 right-0 rounded p-1 text-rail-muted hover:bg-rail-card-active hover:text-rail-text focus:opacity-100 ${editingSequence === seq.id ? "opacity-100" : "opacity-0 group-hover/seq:opacity-100"}`}
                      onClick={() => setEditingSequence(editingSequence === seq.id ? null : seq.id)}
                    >
                      <PencilIcon />
                    </button>
                  ) : null}
                  {editingSequence === seq.id ? (
                    <SequenceEditor
                      sequence={seq}
                      readOnly={readOnly}
                      onChange={(change) =>
                        changeSequences(changeSequence(sequences, seq.id, change, new Date().toISOString()))
                      }
                      onRemove={() => {
                        changeSequences(removeSequence(sequences, seq.id));
                        setEditingSequence(null);
                      }}
                      onDone={() => setEditingSequence(null)}
                    />
                  ) : null}
                </li>
              ) : null,
              ...(hidden ? [] : group.cards.map((card) => renderCard(card, position.get(card.id) ?? 0))),
            ];
          })}
          {dropBefore === "end" ? (
            <li aria-hidden="true" className="relative h-1">
              <DropLine />
            </li>
          ) : null}
        </ol>
      )}
    </nav>
  );
}

function DropLine() {
  return <div aria-hidden="true" className="absolute -top-1.5 right-0 left-0 h-0.5 rounded bg-highlight" />;
}

function CardEditor(props: {
  synopsis: string;
  color: CardColor | null;
  readOnly: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onChange: (change: SceneMetaChange) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDone: () => void;
  /** Left out when this scene already starts a sequence. */
  onStartSequence?: () => void;
}) {
  return (
    <div className="mt-1 flex flex-col gap-2 rounded-md border border-rail-border bg-rail p-2">
      <textarea
        aria-label="Synopsis"
        placeholder="What happens in this scene"
        className="min-h-16 w-full resize-y rounded border border-rail-border bg-rail-card px-2 py-1 text-caption text-rail-text placeholder:text-rail-muted [field-sizing:content] focus:border-highlight focus:outline-none"
        value={props.synopsis}
        disabled={props.readOnly}
        // Keeps keys typed here away from anything listening on the page.
        onKeyDown={(e) => e.stopPropagation()}
        onChange={(e) => props.onChange({ synopsis: e.target.value })}
      />
      <div role="group" aria-label="Card colour" className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-label="No colour"
          aria-pressed={props.color === null}
          disabled={props.readOnly}
          className={`size-5 rounded-full border border-rail-muted ${props.color === null ? "ring-2 ring-rail-text" : ""}`}
          onClick={() => props.onChange({ color: null })}
        />
        {CARD_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c[0]!.toUpperCase() + c.slice(1)}
            aria-pressed={props.color === c}
            disabled={props.readOnly}
            className={`size-5 rounded-full ${COLOR_CLASS[c]} ${props.color === c ? "ring-2 ring-rail-text ring-offset-1 ring-offset-rail" : ""}`}
            onClick={() => props.onChange({ color: c })}
          />
        ))}
      </div>
      <div className="flex gap-1.5">
        <button type="button" className={smallButton} disabled={!props.canMoveUp} onClick={props.onMoveUp}>
          Move up
        </button>
        <button type="button" className={smallButton} disabled={!props.canMoveDown} onClick={props.onMoveDown}>
          Move down
        </button>
        <button type="button" className={`${smallButton} ml-auto`} onClick={props.onDone}>
          Done
        </button>
      </div>
      {props.onStartSequence ? (
        <button
          type="button"
          className={`${smallButton} self-start`}
          disabled={props.readOnly}
          onClick={props.onStartSequence}
        >
          Start a sequence here
        </button>
      ) : null}
    </div>
  );
}

function SequenceEditor(props: {
  sequence: Sequence;
  readOnly: boolean;
  onChange: (change: { name?: string; color?: CardColor | null }) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  return (
    <div className="mt-1 mb-1 flex flex-col gap-2 rounded-md border border-rail-border bg-rail p-2">
      <input
        aria-label="Sequence name"
        // A new sequence opens here so it can be named straight away.
        autoFocus
        onFocus={(e) => e.target.select()}
        className="w-full rounded border border-rail-border bg-rail-card px-2 py-1 text-caption text-rail-text focus:border-highlight focus:outline-none"
        value={props.sequence.name}
        disabled={props.readOnly}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") props.onDone();
        }}
        onChange={(e) => props.onChange({ name: e.target.value })}
      />
      <div role="group" aria-label="Sequence colour" className="flex flex-wrap items-center gap-1.5">
        {[null, ...CARD_COLORS].map((c) => (
          <button
            key={c ?? "none"}
            type="button"
            aria-label={c ? c[0]!.toUpperCase() + c.slice(1) : "No colour"}
            aria-pressed={(props.sequence.color ?? null) === c}
            disabled={props.readOnly}
            className={`size-5 rounded-full ${c ? COLOR_CLASS[c] : "border border-rail-muted"} ${(props.sequence.color ?? null) === c ? "ring-2 ring-rail-text ring-offset-1 ring-offset-rail" : ""}`}
            onClick={() => props.onChange({ color: c })}
          />
        ))}
      </div>
      <div className="flex gap-1.5">
        <button type="button" className={smallButton} disabled={props.readOnly} onClick={props.onRemove}>
          Remove sequence
        </button>
        <button type="button" className={`${smallButton} ml-auto`} onClick={props.onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

// How many Scene Lab sections the writer has started on. A count, never a score.
function LabDots({ started }: { started: readonly boolean[] }) {
  const count = started.filter(Boolean).length;
  return (
    <span data-testid="scene-lab-progress" className="mt-1 flex items-center gap-1 text-micro text-rail-muted">
      {started.map((on, i) => (
        <span key={i} aria-hidden="true" className={"size-1.5 rounded-full " + (on ? "bg-highlight" : "bg-rail-border")} />
      ))}
      <span className="ml-1">
        {count} of {started.length}
      </span>
    </span>
  );
}

import { useEffect, useRef, useState, type DragEvent } from "react";
import type { SceneNumberMode } from "../../core/model/project";
import { PencilIcon } from "../../ui/icons";
import { CARD_COLORS, type CardColor, type SceneMeta } from "./sceneMeta";
import type { SceneCard } from "./sceneList";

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
          {cards.map((card, index) => {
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
                    "relative flex w-full flex-col gap-1 overflow-hidden rounded-md py-2 pr-10 pl-4 text-left transition-colors " +
                    (active ? "bg-rail-card-active ring-1 ring-highlight" : "bg-rail-card hover:bg-rail-card-active")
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
                  />
                ) : null}
              </li>
            );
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
    </div>
  );
}

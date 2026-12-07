import { useEffect, useRef } from "react";
import type { SceneCard } from "./sceneList";

type Props = {
  cards: readonly SceneCard[];
  currentId: string | null;
  onPick: (card: SceneCard) => void;
};

const STRIPE: Record<SceneCard["place"], string> = {
  int: "bg-scene-int",
  ext: "bg-scene-ext",
  other: "bg-scene-other",
};

// The scene list down the left of the script: one card per scene, the one
// being written marked, and a click takes the cursor there.
export function SceneCards({ cards, currentId, onPick }: Props) {
  const current = useRef<HTMLButtonElement>(null);
  // Keep the card being written in view as the cursor moves through the script.
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [currentId]);

  return (
    <nav aria-label="Scenes" className="flex h-full w-72 flex-col border-r border-rail-border bg-rail-panel text-rail-text">
      <div className="flex items-baseline justify-between px-4 pt-4 pb-2">
        <h2 className="text-label font-semibold tracking-wide uppercase">Scenes</h2>
        <span className="text-caption text-rail-muted">{cards.length}</span>
      </div>
      {cards.length === 0 ? (
        <p className="px-4 text-caption text-rail-muted">Scenes appear here as you write scene headings.</p>
      ) : (
        <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-4">
          {cards.map((card) => {
            const active = card.id === currentId;
            return (
              <li key={card.id}>
                <button
                  ref={active ? current : undefined}
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => onPick(card)}
                  className={
                    "relative flex w-full flex-col gap-1 overflow-hidden rounded-md py-2 pr-3 pl-4 text-left transition-colors " +
                    (active
                      ? "bg-rail-card-active ring-1 ring-highlight"
                      : "bg-rail-card hover:bg-rail-card-active")
                  }
                >
                  <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${STRIPE[card.place]}`} />
                  <span className="flex items-baseline justify-between gap-2 text-caption text-rail-muted">
                    <span className={active ? "font-semibold text-highlight" : "font-semibold"}>{card.number}</span>
                    {card.page === undefined ? null : <span>p. {card.page}</span>}
                  </span>
                  <span className="line-clamp-2 text-caption font-semibold">{card.heading}</span>
                  {card.summary ? <span className="line-clamp-2 text-caption text-rail-muted">{card.summary}</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </nav>
  );
}

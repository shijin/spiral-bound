import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import type { Person } from "../characters/relationships";
import { scenesByMark, type Theme, type ThemeChange } from "./theme";
import { dayLabel, storyOrder, timelineRows, type TimelineRow } from "./timeline";

type Props = {
  theme: Theme | null;
  /** Everyone in the story, script cast first. */
  people: readonly Person[];
  /** The script's scenes, or null before they are laid out. */
  cards: readonly SceneCard[] | null;
  /** A scene's Scene Lab answers, where its theme mark is kept. */
  answersOf: (sceneId: string) => Readonly<Record<string, string>> | undefined;
  readOnly: boolean;
  onThemeChange: (change: ThemeChange) => void;
  /** Opens a scene in the script, with the Scene Lab beside it. */
  onOpenScene: (sceneId: string) => void;
  onOpenGlossary: (term: string) => void;
  hasTerm: (term: string) => boolean;
};

const fieldClass =
  "w-full resize-none rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary transition-colors [field-sizing:content] focus:border-accent focus:outline-none disabled:opacity-60";

/** How many characters' views show before "Show everyone". */
const FIRST_VIEWS = 6;

// The story as a whole, in the writer's words: its theme for now, and later
// its timeline, and later its ticking clock.
export function StoryPanel(props: Props) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-7 py-6">
      <div>
        <h2 className="text-h1">Story</h2>
        <p className="mt-1 text-meta text-text-secondary">
          Your own answers about the whole story. They are kept beside the script and shown scene by scene.
        </p>
      </div>
      <ThemeCard {...props} />
      <TimelineCard cards={props.cards ?? []} answersOf={props.answersOf} onOpenScene={props.onOpenScene} />
    </div>
  );
}

function ThemeCard(props: Props) {
  const { theme, people, readOnly, onThemeChange } = props;
  const [everyone, setEveryone] = useState(false);
  const term = ["Theme", "Thematic Question"].find(props.hasTerm) ?? null;
  // Anyone with a view written stays in the short list.
  const withView = people.filter((p) => theme?.views[p.key]?.trim());
  // The first few in story order, plus anyone with a view, kept in story order.
  const keep = new Set(
    [...withView, ...people.filter((p) => !withView.includes(p))].slice(0, Math.max(FIRST_VIEWS, withView.length)),
  );
  const shown = everyone ? people : people.filter((p) => keep.has(p));
  const cards = props.cards ?? [];
  const marks = scenesByMark(
    cards.map((c) => c.id),
    props.answersOf,
  );
  const cardOf = (id: string) => cards.find((c) => c.id === id)!;

  return (
    <section aria-label="Theme" className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 shadow-lg shadow-black/10">
      <div className="flex items-center gap-2">
        <h3 className="text-micro font-bold tracking-widest text-accent uppercase">Theme</h3>
        {term ? (
          <button
            type="button"
            aria-label="What is a theme?"
            className="grid size-5 place-items-center rounded-full border border-border-strong text-micro text-text-secondary transition-colors hover:border-accent hover:text-accent"
            onClick={() => props.onOpenGlossary(term)}
          >
            ?
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <label className="flex flex-col gap-1 text-caption text-text-secondary">
          Central theme
          <textarea
            rows={1}
            disabled={readOnly}
            placeholder="What is this story about, underneath the plot?"
            className={fieldClass}
            value={theme?.central ?? ""}
            onChange={(e) => onThemeChange({ central: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1 text-caption text-text-secondary">
          Thematic question
          <textarea
            rows={1}
            disabled={readOnly}
            placeholder="The question the story asks, and answers by its end"
            className={fieldClass}
            value={theme?.question ?? ""}
            onChange={(e) => onThemeChange({ question: e.target.value })}
          />
        </label>
      </div>

      <h4 className="mt-5 mb-2 text-caption text-text-secondary">Each character's view</h4>
      {people.length === 0 ? (
        <p className="text-meta text-text-tertiary">Characters appear here as you write cues or add them in Cast.</p>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {shown.map((p) => (
            <label key={p.key} className="grid grid-cols-[8rem_1fr] items-start gap-2">
              <span className="truncate pt-2 text-label text-text-primary" title={p.name}>
                {p.name}
              </span>
              <textarea
                rows={1}
                disabled={readOnly}
                aria-label={`${p.name}'s view of the theme`}
                placeholder={`How does ${p.name} see it?`}
                className={fieldClass}
                value={theme?.views[p.key] ?? ""}
                onChange={(e) => onThemeChange({ view: { key: p.key, text: e.target.value } })}
              />
            </label>
          ))}
        </div>
      )}
      {people.length > shown.length ? (
        <button type="button" className="mt-2 text-caption text-accent hover:underline" onClick={() => setEveryone(true)}>
          Show everyone ({people.length})
        </button>
      ) : null}

      <div className="mt-5 border-t border-border-subtle pt-4">
        <p data-testid="theme-marks" className="text-caption text-text-secondary">
          Marked in Scene Lab: <b className="text-success">{marks.explores.length} explore it</b> ·{" "}
          <b className="text-accent">{marks.challenges.length} challenge it</b> · {marks.unmarked} not marked
        </p>
        {(
          [
            ["Scenes that explore it", marks.explores],
            ["Scenes that challenge it", marks.challenges],
          ] as const
        ).map(([label, ids]) =>
          ids.length > 0 ? (
            <div key={label} className="mt-2">
              <p className="mb-1 text-caption text-text-tertiary">{label}</p>
              <ul aria-label={label} className="flex flex-wrap gap-1.5">
                {ids.map((id) => {
                  const c = cardOf(id);
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        className="rounded-full border border-border-strong px-2.5 py-1 text-caption transition-colors hover:border-accent hover:text-accent"
                        onClick={() => props.onOpenScene(id)}
                      >
                        {c.number ? `${c.number}. ` : ""}
                        {c.heading || "Untitled scene"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null,
        )}
        {marks.explores.length + marks.challenges.length === 0 ? (
          <p className="mt-1 text-caption text-text-tertiary">
            In the Scene Lab beside the script, you can mark a scene as exploring or challenging the theme.
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Every scene with its story day, in page order or in the order things happen. */
function TimelineCard(props: {
  cards: readonly SceneCard[];
  answersOf: Props["answersOf"];
  onOpenScene: (sceneId: string) => void;
}) {
  const [order, setOrder] = useState<"page" | "story">("page");
  const rows = timelineRows(props.cards, props.answersOf);
  const shown = order === "page" ? rows : storyOrder(rows);
  const set = rows.filter((r) => r.day !== null || r.flashback).length;
  return (
    <section aria-label="Timeline" className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 shadow-lg shadow-black/10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-micro font-bold tracking-widest text-accent uppercase">Timeline</h3>
          <p data-testid="timeline-count" className="mt-1 text-caption text-text-secondary">
            {set} of {rows.length} scenes have a story day. Set it in the Scene Lab beside the script.
          </p>
        </div>
        <div role="radiogroup" aria-label="Order" className="flex gap-0.5 rounded-xl border border-border-subtle bg-bg-sunken p-1">
          {(
            [
              ["page", "Page order"],
              ["story", "Story order"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={order === value}
              className={
                "rounded-lg px-3 py-1 text-label transition-colors " +
                (order === value ? "bg-bg-elevated font-semibold text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary")
              }
              onClick={() => setOrder(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-meta text-text-tertiary">Scenes appear here once the script has scene headings.</p>
      ) : (
        <ol aria-label="Scenes on the timeline" className="mt-3 flex gap-2 overflow-x-auto pb-2">
          {shown.map((row) => (
            <li key={row.card.id} className="shrink-0">
              <TimelineTile row={row} onOpen={() => props.onOpenScene(row.card.id)} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function TimelineTile({ row, onOpen }: { row: TimelineRow; onOpen: () => void }) {
  const label = dayLabel(row);
  return (
    <button
      type="button"
      data-testid="timeline-scene"
      onClick={onOpen}
      className={
        "flex h-full w-36 flex-col gap-1 rounded-xl border p-2.5 text-left transition-all hover:-translate-y-px hover:border-accent/60 " +
        (row.flashback
          ? "border-scene-other/60 bg-scene-other/10"
          : label
            ? "border-border-subtle bg-bg-sunken"
            : "border-dashed border-border-strong bg-transparent")
      }
    >
      <span className="flex justify-between gap-2 text-caption">
        <b className={row.flashback ? "text-scene-other" : label ? "text-text-primary" : "text-text-tertiary"}>
          {row.day !== null ? `Day ${row.day}` : row.flashback ? "Past" : "Day ?"}
        </b>
        <span className="text-text-tertiary">{row.card.number ? `Sc ${row.card.number}` : `p. ${row.card.page ?? "?"}`}</span>
      </span>
      <span className="line-clamp-2 text-caption font-semibold text-text-primary">{row.card.heading || "Untitled scene"}</span>
      <span className="text-micro text-text-tertiary">
        {[row.flashback ? "Flashback" : null, row.time].filter(Boolean).join(" · ") || (label ? "" : "No story day yet")}
      </span>
      {row.note ? <span className="text-micro text-warning">{row.note}</span> : null}
    </button>
  );
}

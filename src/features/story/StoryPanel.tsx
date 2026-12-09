import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import type { Person } from "../characters/relationships";
import { CloseIcon } from "../../ui/icons";
import { scenesByMark, type Theme, type ThemeChange } from "./theme";
import { dayLabel, storyOrder, timelineRows, TIMES, type TimelineRow } from "./timeline";
import {
  addDeadline,
  changeDeadline,
  daysLeft,
  mainDeadline,
  removeDeadline,
  type Clock,
  type Deadline,
  type DeadlineChange,
} from "./clock";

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
  deadlines: readonly Deadline[];
  clock: Clock | null;
  onDeadlinesChange: (next: Deadline[]) => void;
  onEscalationChange: (text: string) => void;
};

const fieldClass =
  "w-full resize-none rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary transition-colors [field-sizing:content] focus:border-accent focus:outline-none disabled:opacity-60";

/** How many characters' views show before "Show everyone". */
const FIRST_VIEWS = 6;

// The story as a whole, in the writer's words: its theme, its ticking clock,
// and the timeline of its scenes.
export function StoryPanel(props: Props) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5 px-7 py-6">
      <div>
        <h2 className="text-h1">Story</h2>
        <p className="mt-1 text-meta text-text-secondary">
          Your own answers about the whole story. They are kept beside the script and shown scene by scene.
        </p>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <ThemeCard {...props} />
        <ClockCard {...props} />
      </div>
      <TimelineCard
        cards={props.cards ?? []}
        answersOf={props.answersOf}
        onOpenScene={props.onOpenScene}
        deadline={mainDeadline(props.deadlines)}
      />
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

      <div className="mt-3 grid gap-3">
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
        <div className="grid gap-2">
          {shown.map((p) => (
            <label key={p.key} className="grid grid-cols-[7rem_1fr] items-start gap-2">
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
  /** The story deadline the scenes are measured against, if any. */
  deadline: Deadline | null;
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
              <TimelineTile
                row={row}
                left={props.deadline && !row.flashback ? daysLeft(row.day, props.deadline) : null}
                onOpen={() => props.onOpenScene(row.card.id)}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function TimelineTile({ row, left, onOpen }: { row: TimelineRow; left: string | null; onOpen: () => void }) {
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
      {left ? (
        <span data-testid="days-left" className="text-micro font-semibold text-accent">
          {left}
        </span>
      ) : null}
      {row.note ? <span className="text-micro text-warning">{row.note}</span> : null}
    </button>
  );
}

/** Deadlines for the story and its characters, what is at stake, and how the pressure builds. */
function ClockCard(props: Props) {
  const { deadlines, readOnly, people } = props;
  const now = () => new Date().toISOString();
  const change = (id: string, c: DeadlineChange) => props.onDeadlinesChange(changeDeadline(deadlines, id, c, now()));
  const term = ["Ticking Clock", "Ticking Bomb", "Stakes"].find(props.hasTerm) ?? null;
  return (
    <section
      aria-label="Ticking clock"
      className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 shadow-lg shadow-black/10"
    >
      <div className="flex items-center gap-2">
        <h3 className="text-micro font-bold tracking-widest text-accent uppercase">Ticking clock</h3>
        {term ? (
          <button
            type="button"
            aria-label="What is a ticking clock?"
            className="grid size-5 place-items-center rounded-full border border-border-strong text-micro text-text-secondary transition-colors hover:border-accent hover:text-accent"
            onClick={() => props.onOpenGlossary(term)}
          >
            ?
          </button>
        ) : null}
      </div>
      {deadlines.length === 0 ? (
        <p className="mt-2 text-meta text-text-tertiary">
          No deadlines yet. Add the story's deadline, or a character's, and each scene shows how many days are left.
        </p>
      ) : (
        <ol aria-label="Deadlines" className="mt-3 flex flex-col gap-2.5">
          {deadlines.map((d) => (
            <DeadlineRow
              key={d.id}
              deadline={d}
              people={people}
              readOnly={readOnly}
              onChange={(c) => change(d.id, c)}
              onRemove={() => props.onDeadlinesChange(removeDeadline(deadlines, d.id))}
            />
          ))}
        </ol>
      )}
      <button
        type="button"
        disabled={readOnly}
        className="mt-3 rounded-lg border border-border-strong px-3 py-1.5 text-label transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        onClick={() => props.onDeadlinesChange(addDeadline(deadlines, now()))}
      >
        + Add a deadline
      </button>
      <label className="mt-4 flex flex-col gap-1 text-caption text-text-secondary">
        Escalation
        <textarea
          rows={2}
          disabled={readOnly}
          placeholder="How does the pressure build, day by day?"
          className={fieldClass}
          value={props.clock?.escalation ?? ""}
          onChange={(e) => props.onEscalationChange(e.target.value)}
        />
      </label>
    </section>
  );
}

function DeadlineRow(props: {
  deadline: Deadline;
  people: readonly Person[];
  readOnly: boolean;
  onChange: (change: DeadlineChange) => void;
  onRemove: () => void;
}) {
  const { deadline: d, readOnly, onChange } = props;
  const [asking, setAsking] = useState(false);
  const name = d.what.trim() || "this deadline";
  const small =
    "rounded-lg border border-border-subtle bg-bg-sunken px-2 py-1 text-caption text-text-primary focus:border-accent focus:outline-none disabled:opacity-60";
  return (
    <li data-testid="deadline" className="rounded-xl border border-border-subtle bg-bg-sunken/60 p-3">
      <div className="flex items-start gap-3">
        <div className="flex shrink-0 flex-col items-center gap-1">
          <label className="flex items-baseline gap-1 text-caption text-text-secondary">
            Day
            <input
              aria-label={`Day of ${name}`}
              inputMode="numeric"
              placeholder="?"
              disabled={readOnly}
              className="w-12 rounded-lg border border-border-subtle bg-bg-sunken px-1 py-1 text-center text-h4 font-bold text-accent placeholder:text-text-tertiary focus:border-accent focus:outline-none"
              value={d.day ?? ""}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "");
                const day = /^-?\d+$/.test(raw) ? Number.parseInt(raw, 10) : null;
                onChange({ day });
              }}
            />
          </label>
          <select
            aria-label={`Time of ${name}`}
            disabled={readOnly}
            className={small}
            value={d.time}
            onChange={(e) => onChange({ time: e.target.value })}
          >
            <option value="">Any time</option>
            {TIMES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <input
              aria-label="What the deadline is"
              placeholder="What has to happen, or what happens, by then?"
              disabled={readOnly}
              className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-label font-semibold text-text-primary placeholder:font-normal placeholder:text-text-tertiary hover:border-border-subtle focus:border-accent focus:outline-none"
              value={d.what}
              onChange={(e) => onChange({ what: e.target.value })}
            />
            <select
              aria-label={`Whose deadline is ${name}`}
              disabled={readOnly}
              className={small}
              value={d.who ?? ""}
              onChange={(e) => onChange({ who: e.target.value || null })}
            >
              <option value="">The story</option>
              {props.people.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name}
                </option>
              ))}
            </select>
            {asking ? (
              <span role="alert" className="flex items-center gap-1 text-caption">
                <button type="button" className="rounded-md border border-error px-2 py-1 text-error" onClick={props.onRemove}>
                  Remove
                </button>
                <button type="button" className="rounded-md border border-border-strong px-2 py-1" onClick={() => setAsking(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Remove ${name}`}
                disabled={readOnly}
                className="rounded-md p-1 text-text-tertiary transition-colors hover:text-text-primary disabled:opacity-40"
                onClick={() => setAsking(true)}
              >
                <CloseIcon />
              </button>
            )}
          </div>
          <textarea
            aria-label={`If ${name} is missed, outside`}
            rows={1}
            disabled={readOnly}
            placeholder="If missed: what is lost in their world?"
            className={fieldClass}
            value={d.external}
            onChange={(e) => onChange({ external: e.target.value })}
          />
          <textarea
            aria-label={`If ${name} is missed, inside`}
            rows={1}
            disabled={readOnly}
            placeholder="And what does it cost them inside?"
            className={fieldClass}
            value={d.personal}
            onChange={(e) => onChange({ personal: e.target.value })}
          />
        </div>
      </div>
    </li>
  );
}

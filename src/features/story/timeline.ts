import type { SceneCard } from "../../editor/scenes/sceneList";

// The story's own clock: which day of the story each scene happens on. The
// writer sets it in the Scene Lab; nothing is guessed. Kept with the scene's
// Scene Lab answers, so it travels with the scene, but it is not a lettered
// section and is not counted in the Lab's progress.

export const DAY_KEY = "story.day";
export const TIME_KEY = "story.time";
export const FLASHBACK_KEY = "story.flashback";

export const TIMES = [
  { value: "dawn", label: "Dawn" },
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
  { value: "night", label: "Night" },
] as const;

type Answers = Readonly<Record<string, string>> | undefined;

/** The story day as a whole number, or null when not set. Day 0 and earlier are allowed, for a prologue. */
export function dayOf(answers: Answers): number | null {
  const raw = answers?.[DAY_KEY]?.trim() ?? "";
  if (!/^-?\d+$/.test(raw)) return null;
  return Number.parseInt(raw, 10);
}

export function timeLabel(value: string | undefined): string | null {
  return TIMES.find((t) => t.value === value)?.label ?? null;
}

export type TimelineRow = {
  readonly card: SceneCard;
  readonly day: number | null;
  /** Time of day, as a label, if set. */
  readonly time: string | null;
  readonly flashback: boolean;
  /**
   * A plain fact about the order, never a warning: set when this scene's day
   * is earlier than an earlier scene's, and the scene is not a flashback.
   */
  readonly note: string | null;
};

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** Every scene in page order, with the writer's story day and time. */
export function timelineRows(cards: readonly SceneCard[], answersOf: (sceneId: string) => Answers): TimelineRow[] {
  let latest: number | null = null;
  return cards.map((card) => {
    const answers = answersOf(card.id);
    const day = dayOf(answers);
    const flashback = answers?.[FLASHBACK_KEY] === "yes";
    let note: string | null = null;
    if (!flashback && day !== null) {
      if (latest !== null && day < latest) note = `Story goes back ${plural(latest - day, "day")}`;
      latest = latest === null ? day : Math.max(latest, day);
    }
    return { card, day, time: timeLabel(answers?.[TIME_KEY]), flashback, note };
  });
}

const TIME_ORDER: readonly string[] = TIMES.map((t) => t.label);

/**
 * The scenes in the order they happen in the story: by day, then time of
 * day, then page. Flashbacks with no day come first, as the past. Scenes with
 * no day yet come last, in page order.
 */
export function storyOrder(rows: readonly TimelineRow[]): TimelineRow[] {
  const rank = (r: TimelineRow) => (r.day === null ? (r.flashback ? 0 : 2) : 1);
  const timeRank = (r: TimelineRow) => (r.time === null ? -1 : TIME_ORDER.indexOf(r.time));
  return rows
    .map((r, page) => ({ r, page }))
    .sort(
      (a, b) =>
        rank(a.r) - rank(b.r) ||
        (a.r.day ?? 0) - (b.r.day ?? 0) ||
        timeRank(a.r) - timeRank(b.r) ||
        a.page - b.page,
    )
    .map(({ r }) => r);
}

/** "Day 2 · Night", "Flashback · Day 1", "Flashback", or null when nothing is set. */
export function dayLabel(row: Pick<TimelineRow, "day" | "time" | "flashback">): string | null {
  const parts = [row.flashback ? "Flashback" : null, row.day !== null ? `Day ${row.day}` : null, row.time].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The day of the nearest earlier scene that has one, flashbacks left out, to offer "same day as before". */
export function previousDay(
  cards: readonly SceneCard[],
  sceneId: string,
  answersOf: (sceneId: string) => Answers,
): number | null {
  const at = cards.findIndex((c) => c.id === sceneId);
  for (let i = at - 1; i >= 0; i--) {
    const answers = answersOf(cards[i]!.id);
    const day = dayOf(answers);
    if (day !== null && answers?.[FLASHBACK_KEY] !== "yes") return day;
  }
  return null;
}

import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";
import { STORY_ENTRY } from "./theme";

// The ticking clock: deadlines the story or a character is racing, on a
// story day, with what is lost if they are missed, and how the pressure
// builds. Scenes are measured against a deadline using the story day the
// writer gave them. The app only states how many days are left; it never
// says a scene is wrong for being after a deadline.
//
// Kept in story/story.json beside the theme: "deadline" items, and one
// "clock" item for the escalation.

export type Deadline = {
  readonly id: string;
  readonly kind: "deadline";
  readonly what: string;
  /** Name key of the character racing it, or null for the whole story. */
  readonly who: string | null;
  /** The story day it falls on. */
  readonly day: number | null;
  /** Time of day, a key from TIMES, or "". */
  readonly time: string;
  /** What is lost in the world if it is missed. */
  readonly external: string;
  /** What it costs them inside. */
  readonly personal: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type Clock = {
  readonly id: string;
  readonly kind: "clock";
  /** How the pressure builds, in the writer's words. */
  readonly escalation: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

const deadlineSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.literal("deadline"),
  what: z.string().default(""),
  who: z.string().min(1).nullable().default(null),
  day: z.number().int().nullable().default(null),
  time: z.string().default(""),
  external: z.string().default(""),
  personal: z.string().default(""),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const clockSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.literal("clock"),
  escalation: z.string().default(""),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function readDeadlines(entries: ReadonlyMap<string, unknown>): Deadline[] {
  return readCollection(entries, STORY_ENTRY, deadlineSchema).items;
}

/** The theme and anything else in the file are kept. */
export function writeDeadlines(entries: ReadonlyMap<string, unknown>, deadlines: readonly Deadline[]): Map<string, unknown> {
  return writeCollection(entries, STORY_ENTRY, deadlineSchema, deadlines);
}

export function readClock(entries: ReadonlyMap<string, unknown>): Clock | null {
  return readCollection(entries, STORY_ENTRY, clockSchema).items[0] ?? null;
}

export function writeClock(entries: ReadonlyMap<string, unknown>, clock: Clock): Map<string, unknown> {
  return writeCollection(entries, STORY_ENTRY, clockSchema, [clock]);
}

export function changeEscalation(clock: Clock | null, escalation: string, now: string): Clock {
  return { ...(clock ?? { id: newId(), kind: "clock", escalation: "", createdAt: now }), escalation, updatedAt: now };
}

export function addDeadline(deadlines: readonly Deadline[], now: string): Deadline[] {
  return [
    ...deadlines,
    { id: newId(), kind: "deadline", what: "", who: null, day: null, time: "", external: "", personal: "", createdAt: now, updatedAt: now },
  ];
}

export type DeadlineChange = Partial<Pick<Deadline, "what" | "who" | "day" | "time" | "external" | "personal">>;

export function changeDeadline(deadlines: readonly Deadline[], id: string, change: DeadlineChange, now: string): Deadline[] {
  return deadlines.map((d) => (d.id === id ? { ...d, ...change, updatedAt: now } : d));
}

export function removeDeadline(deadlines: readonly Deadline[], id: string): Deadline[] {
  return deadlines.filter((d) => d.id !== id);
}

/**
 * How a scene on a story day stands against a deadline, as a plain fact:
 * "3 days left", "1 day left", "Deadline day" or "After the deadline".
 * Null when either has no day.
 */
export function daysLeft(sceneDay: number | null, deadline: Pick<Deadline, "day">): string | null {
  if (sceneDay === null || deadline.day === null) return null;
  const left = deadline.day - sceneDay;
  if (left > 1) return `${left} days left`;
  if (left === 1) return "1 day left";
  if (left === 0) return "Deadline day";
  return "After the deadline";
}

/**
 * The deadline a scene is measured against on the timeline: the first story
 * deadline (not a character's) that has a day, in the writer's order.
 */
export function mainDeadline(deadlines: readonly Deadline[]): Deadline | null {
  return deadlines.find((d) => d.who === null && d.day !== null) ?? null;
}

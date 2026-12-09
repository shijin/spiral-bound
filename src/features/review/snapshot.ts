import { z } from "zod";
import { ELEMENT_TYPES, MARKS } from "../../core/model/screenplay";
import type { SharedSnapshot } from "./shares";

// Reads a shared snapshot on the reviewer's side. It was made by this app,
// but possibly by an older or newer copy of it, so it is checked rather than
// trusted.

const runSchema = z.looseObject({ text: z.string(), marks: z.array(z.enum(MARKS)).optional() });
const elementSchema = z.looseObject({
  id: z.string().min(1),
  type: z.enum(ELEMENT_TYPES),
  content: z.array(runSchema),
  sceneNumber: z.string().nullable().optional(),
});
const snapshotSchema = z.looseObject({
  v: z.literal(1),
  kind: z.enum(["script", "scene"]),
  title: z.string(),
  writer: z.string().default(""),
  note: z.string().default(""),
  sceneNumbers: z.record(z.string(), z.string()).default({}),
  elements: z.array(elementSchema),
});

export function readSnapshot(value: unknown): SharedSnapshot | null {
  const parsed = snapshotSchema.safeParse(value);
  return parsed.success ? (parsed.data as SharedSnapshot) : null;
}

/** The scene heading each element belongs to. Lines before the first heading belong to none. */
export function sceneOfEach(snapshot: SharedSnapshot): Map<string, string> {
  const out = new Map<string, string>();
  let scene: string | null = null;
  for (const el of snapshot.elements) {
    if (el.type === "sceneHeading") scene = el.id;
    if (scene) out.set(el.id, scene);
  }
  return out;
}

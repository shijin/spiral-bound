import { z } from "zod";
import { readCollection, writeCollection } from "../../core/format/collection";
import { newId } from "../../core/model/ids";

// The story's theme, in the writer's own words: the central theme, the
// question the story asks, and how each character sees it. Scenes are marked
// in the Scene Lab as exploring or challenging it. The app only gathers and
// counts the marks; it never says a scene should have one.
//
// Kept in story/story.json, which also holds the ticking clock. Every item
// says what kind it is, and kinds this version does not know are kept.

export const STORY_ENTRY = "story/story.json";

export type Theme = {
  readonly id: string;
  readonly kind: "theme";
  readonly central: string;
  readonly question: string;
  /** Each character's view of the theme, by name key. */
  readonly views: Readonly<Record<string, string>>;
  readonly createdAt: string;
  readonly updatedAt: string;
};

const themeSchema = z.looseObject({
  id: z.string().min(1),
  kind: z.literal("theme"),
  central: z.string().default(""),
  question: z.string().default(""),
  views: z.record(z.string(), z.string()).default({}),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export function readTheme(entries: ReadonlyMap<string, unknown>): Theme | null {
  return readCollection(entries, STORY_ENTRY, themeSchema).items[0] ?? null;
}

export function writeTheme(entries: ReadonlyMap<string, unknown>, theme: Theme): Map<string, unknown> {
  return writeCollection(entries, STORY_ENTRY, themeSchema, [theme]);
}

export type ThemeChange = { central: string } | { question: string } | { view: { key: string; text: string } };

export function changeTheme(theme: Theme | null, change: ThemeChange, now: string): Theme {
  const was: Theme = theme ?? { id: newId(), kind: "theme", central: "", question: "", views: {}, createdAt: now, updatedAt: now };
  if ("view" in change) {
    const views: Record<string, string> = { ...was.views };
    if (change.view.text.trim() === "") delete views[change.view.key];
    else views[change.view.key] = change.view.text;
    return { ...was, views, updatedAt: now };
  }
  return { ...was, ...change, updatedAt: now };
}

// ---- Marks on scenes, kept with the scene's Scene Lab answers ----

/** The Scene Lab answer key for a scene's link to the theme. Not a Lab section, so not counted in its progress. */
export const THEME_MARK = "story.theme";

export const THEME_MARKS = [
  { value: "explores", label: "Explores it" },
  { value: "challenges", label: "Challenges it" },
] as const;

export type ThemeMark = (typeof THEME_MARKS)[number]["value"];

/** The scenes marked as exploring or challenging the theme, in script order. */
export function scenesByMark(
  sceneIds: readonly string[],
  answersOf: (sceneId: string) => Readonly<Record<string, string>> | undefined,
): { explores: string[]; challenges: string[]; unmarked: number } {
  const explores: string[] = [];
  const challenges: string[] = [];
  for (const id of sceneIds) {
    const mark = answersOf(id)?.[THEME_MARK];
    if (mark === "explores") explores.push(id);
    else if (mark === "challenges") challenges.push(id);
  }
  return { explores, challenges, unmarked: sceneIds.length - explores.length - challenges.length };
}

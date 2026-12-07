import type { Id } from "./ids";

export const PAGE_SPECS = ["us-letter", "a4"] as const;
export type PageSpecId = (typeof PAGE_SPECS)[number];

export type SceneNumberMode = "off" | "left" | "both";

export type ProjectSettings = {
  readonly pageSpec: PageSpecId;
  readonly sceneNumbers: SceneNumberMode;
  readonly showMoreContinued: boolean;
};

export type Project = {
  readonly id: Id;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly settings: ProjectSettings;
};

export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  pageSpec: "us-letter",
  sceneNumbers: "off",
  showMoreContinued: true,
};
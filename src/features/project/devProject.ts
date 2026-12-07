import type { ProjectContents } from "../../core/format/write";
import { makeSampleContents } from "../../core/testing/sampleProject";
import { makeDemoElements } from "../dev/demoScript";
import { makeLongScript } from "../dev/longScript";

// Temporary, until My Stories (P1.18) lets writers create and open their
// own projects. The demo and the speed test are kept as separate projects
// so they never overwrite each other's saved work.

// Fixed ids, so reopening the app finds the same saved work. (The sample
// project gets a new random id each time it is made.)
const DEMO_PROJECT_ID = "00000000-0000-4000-8000-00000000d3e0";
const LONG_PROJECT_ID = "00000000-0000-4000-8000-00000000f00d";

export function makeDevProject(kind: "demo" | "long"): ProjectContents {
  const base = makeSampleContents();
  if (kind === "long") {
    return {
      ...base,
      project: { ...base.project, id: LONG_PROJECT_ID, title: "Speed test" },
      screenplay: { ...base.screenplay, elements: makeLongScript() },
    };
  }
  return {
    ...base,
    project: { ...base.project, id: DEMO_PROJECT_ID },
    screenplay: { ...base.screenplay, elements: makeDemoElements() },
  };
}
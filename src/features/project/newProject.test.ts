import { describe, expect, it } from "vitest";
import { readProjectFile } from "../../core/format/read";
import { writeProjectFile } from "../../core/format/write";
import { makeNewProject } from "./newProject";

const now = "2026-12-07T15:00:00.000Z";

describe("makeNewProject", () => {
  it("uses the title and paper size given", () => {
    const contents = makeNewProject({ title: " Night Crossing ", pageSpec: "a4" }, now);
    expect(contents.project).toMatchObject({ title: "Night Crossing", createdAt: now });
    expect(contents.project.settings.pageSpec).toBe("a4");
    expect(contents.screenplay.titlePage.title).toBe("Night Crossing");
    expect(contents.screenplay.elements).toHaveLength(1);
  });

  it("falls back to Untitled", () => {
    expect(makeNewProject({ title: "  ", pageSpec: "us-letter" }, now).project.title).toBe("Untitled");
  });

  it("gives every new script its own id", () => {
    const a = makeNewProject({ title: "A", pageSpec: "us-letter" }, now);
    const b = makeNewProject({ title: "A", pageSpec: "us-letter" }, now);
    expect(a.project.id).not.toBe(b.project.id);
  });

  it("saves and opens as a valid project file", async () => {
    const contents = makeNewProject({ title: "Night Crossing", pageSpec: "a4" }, now);
    const bytes = await writeProjectFile(contents, {
      savedAt: now,
      appVersion: "0.1.0",
      createdBy: { app: "Spiral Bound", appVersion: "0.1.0" },
    });
    const read = await readProjectFile(bytes);
    expect(read.ok && read.value.problems).toEqual([]);
  });
});

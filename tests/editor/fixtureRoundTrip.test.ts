import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { encodeJson } from "../../src/core/format/encode";
import { readProjectFile } from "../../src/core/format/read";
import { fromEditorDoc, toEditorDoc } from "../../src/editor/convert/convert";
import { screenplaySchemaExtensions } from "../../src/editor/schema/nodes";

// Opening a saved script in the editor and saving it again without typing
// must give back exactly the same screenplay.json bytes. If this fails,
// simply opening a file would silently change a writer's script.

const dir = new URL("../fixtures/formats/", import.meta.url);
const fixtures = readdirSync(dir).filter((name) => name.endsWith(".spiral"));
const schema = getSchema(screenplaySchemaExtensions);

describe("frozen fixtures survive the editor unchanged", () => {
  it("has at least one fixture", () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  for (const name of fixtures) {
    it(name, async () => {
      const bytes = new Uint8Array(readFileSync(new URL(name, dir)));
      const result = await readProjectFile(bytes);
      if (!result.ok) throw new Error(`Could not open ${name}: ${JSON.stringify(result.error)}`);
      const screenplay = result.value.contents.screenplay;

      const node = schema.nodeFromJSON(toEditorDoc(screenplay.elements));
      const back = fromEditorDoc(node.toJSON());
      expect(back.problems).toEqual([]);

      const before = encodeJson(screenplay);
      const after = encodeJson({ ...screenplay, elements: back.elements });
      const text = new TextDecoder();
      expect(text.decode(after)).toBe(text.decode(before));
    });
  }
});

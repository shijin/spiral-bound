import { useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import type { ScreenplayElement } from "../core/model/screenplay";
import { screenplaySchemaExtensions } from "./schema/nodes";
import { toEditorDoc } from "./convert/convert";
import { ScreenplayKeys } from "./keys/ScreenplayKeys";
import { ElementToolbar } from "./ElementToolbar";
import { UniqueIds } from "./ids/UniqueIds";
import { splitLineBreaks } from "./paste/splitLineBreaks";
import { SmartInput } from "./smart/SmartInput";
import { Autocomplete } from "./autocomplete/Autocomplete";
import { AutocompleteMenu } from "./autocomplete/AutocompleteMenu";
import "./editor.css";

type Props = {
  initialElements: readonly ScreenplayElement[];
};

// The writing surface. Enter and Tab move between elements; saving
// arrives in a later step.
export function ScriptEditor({ initialElements }: Props) {
  // Converted once on first render. After that the editor owns the text,
  // so later prop changes are ignored on purpose.
  const [content] = useState(() => toEditorDoc(initialElements));

  const editor = useEditor({
    extensions: [...screenplaySchemaExtensions, ScreenplayKeys, SmartInput, Autocomplete, UniqueIds, UndoRedo],
    content,
    editorProps: {
      transformPastedHTML: splitLineBreaks,
      attributes: {
        class: "sp-page",
        spellcheck: "true",
        "aria-label": "Screenplay",
      },
    },
  });

  return (
    <div>
      <ElementToolbar editor={editor} />
      <div className="sp-desk">
        <EditorContent editor={editor} />
        <AutocompleteMenu editor={editor} />
      </div>
    </div>
  );
}

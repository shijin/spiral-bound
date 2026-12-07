import { useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import type { ScreenplayElement } from "../core/model/screenplay";
import { screenplaySchemaExtensions } from "./schema/nodes";
import { toEditorDoc } from "./convert/convert";
import "./editor.css";

type Props = {
  initialElements: readonly ScreenplayElement[];
};

// The writing surface. For now it only shows and edits text; element
// switching (Tab, Enter) and saving arrive in the next steps.
export function ScriptEditor({ initialElements }: Props) {
  // Converted once on first render. After that the editor owns the text,
  // so later prop changes are ignored on purpose.
  const [content] = useState(() => toEditorDoc(initialElements));

  const editor = useEditor({
    extensions: [...screenplaySchemaExtensions, UndoRedo],
    content,
    editorProps: {
      attributes: {
        class: "sp-page",
        spellcheck: "true",
        "aria-label": "Screenplay",
      },
    },
  });

  return (
    <div className="sp-desk">
      <EditorContent editor={editor} />
    </div>
  );
}

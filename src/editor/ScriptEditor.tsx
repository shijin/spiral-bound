import { useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import type { PageSpecId } from "../core/layout/pageSpec";
import type { ScreenplayElement } from "../core/model/screenplay";
import { useLayout } from "./layout/useLayout";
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
  pageSpec?: PageSpecId;
};

// The writing surface. Enter and Tab move between elements; saving
// arrives in a later step.
export function ScriptEditor({ initialElements, pageSpec = "us-letter" }: Props) {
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

  const layout = useLayout(editor, { spec: pageSpec, showMoreContinued: true, sceneNumbers: false });
  // The id of the element the cursor is in, to say which page it is on.
  const cursorId = useEditorState({
    editor,
    selector: ({ editor: e }) => (e?.state.selection.$from.parent.attrs.id as string | null | undefined) ?? null,
  });
  const page = cursorId ? layout?.pageOf.get(cursorId) : undefined;
  const pageLabel = layout ? `Page ${page ?? 1} of ${layout.pages.length}` : "";

  return (
    <div>
      <ElementToolbar editor={editor} pageLabel={pageLabel} />
      <div className="sp-desk">
        <EditorContent editor={editor} />
        <AutocompleteMenu editor={editor} />
      </div>
    </div>
  );
}

import { Node, mergeAttributes } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Text from "@tiptap/extension-text";
import Bold from "@tiptap/extension-bold";
import Italic from "@tiptap/extension-italic";
import Underline from "@tiptap/extension-underline";
import { ELEMENT_TYPES, type ElementType } from "../../core/model/screenplay";

// The editor's document is a flat list of screenplay elements, mirroring
// screenplay.json. There is deliberately no generic paragraph node: every
// line of a script must have a screenplay type, so nothing untyped can exist.
// Ordinary block tags from other apps. See the action node's parse rules.
export const PLAIN_BLOCK_TAGS = [
  "p", "div", "li", "blockquote", "pre",
  "h1", "h2", "h3", "h4", "h5", "h6",
];

export const ScreenplayDocument = Document.extend({
  content: "element+",
});

// Every element keeps the stable id from the file. Scene analyses, flags and
// mentor comments point at these ids, so the editor must carry them through
// every edit instead of making new ones.
function elementNode(type: ElementType) {
  return Node.create({
    name: type,
    group: "element",
    content: "text*",
    marks: "_",
    defining: true,

    addAttributes() {
      const attrs: Record<string, object> = {
        id: {
          default: null,
          parseHTML: (el: HTMLElement) => el.getAttribute("data-id"),
          renderHTML: (a: { id: string | null }) =>
            a.id ? { "data-id": a.id } : {},
        },
      };
      // Only scene headings can carry a locked scene number such as "12A".
      if (type === "sceneHeading") {
        attrs.sceneNumber = {
          default: null,
          parseHTML: (el: HTMLElement) => el.getAttribute("data-scene-number"),
          renderHTML: (a: { sceneNumber: string | null }) =>
            a.sceneNumber ? { "data-scene-number": a.sceneNumber } : {},
        };
      }
      return attrs;
    },

    parseHTML() {
      const own = [{ tag: `p[data-type="${type}"]` }];
      if (type !== "action") return own;
      // Text pasted from Word, Google Docs, web pages or plain text has no
      // screenplay types. It all lands as action, which the writer can then
      // change with Tab or the element bar. Low priority, so our own copied
      // elements above still keep their types.
      return [
        ...own,
        ...PLAIN_BLOCK_TAGS.map((tag) => ({ tag, priority: 10 })),
      ];
    },

    renderHTML({ HTMLAttributes }) {
      return [
        "p",
        mergeAttributes(HTMLAttributes, {
          "data-type": type,
          class: `sp-el sp-${type}`,
        }),
        0,
      ];
    },
  });
}

export const elementNodes = ELEMENT_TYPES.map(elementNode);

// Everything the editor needs to know the shape of a script, including
// which text styles exist. Behaviour (Tab, Enter, undo) lives in separate
// extensions.
export const screenplaySchemaExtensions = [
  ScreenplayDocument,
  Text,
  ...elementNodes,
  // The three marks the file format allows. Their names match MARKS in
  // the core model. They also bring Ctrl+B, Ctrl+I and Ctrl+U.
  Bold,
  Italic,
  Underline,
];

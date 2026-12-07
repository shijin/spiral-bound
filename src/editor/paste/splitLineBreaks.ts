// Word and Google Docs often put a character name and its dialogue in one
// paragraph, separated by a line break (Shift+Enter). Our elements have no
// line breaks inside them, so without this the two would merge into one
// line. Here every line break becomes the end of one block and the start
// of the next, so each line lands as its own element.

const BLOCK_SELECTOR = "p, div, li, blockquote, pre, h1, h2, h3, h4, h5, h6";

export function splitLineBreaks(html: string): string {
  if (!/<br\b/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");

  for (const br of Array.from(doc.body.querySelectorAll("br"))) {
    const block = br.closest(BLOCK_SELECTOR);
    if (!block || !block.parentNode) {
      // A loose line break outside any block: make it a block boundary.
      br.replaceWith(doc.createElement("p"));
      continue;
    }
    // Move everything before the break into a new block of the same kind,
    // placed just before the current one. extractContents also copies any
    // inline wrappers (bold, spans) that the break sits inside.
    const range = doc.createRange();
    range.setStart(block, 0);
    range.setEndBefore(br);
    const before = block.cloneNode(false) as Element;
    before.appendChild(range.extractContents());
    block.parentNode.insertBefore(before, block);
    br.remove();
  }
  return doc.body.innerHTML;
}

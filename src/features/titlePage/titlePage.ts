import type { TitlePage } from "../../core/model/screenplay";

// Small pure helpers for editing the title page. Empty fields are left out
// of the saved file rather than stored as empty strings.

export type TitleField = "title" | "credit" | "source" | "draftLabel" | "draftDate" | "contact" | "notes";

export function setTitleField(page: TitlePage, field: TitleField, value: string): TitlePage {
  const next: Record<string, unknown> = { ...page };
  if (value.trim() === "") delete next[field];
  else next[field] = value;
  return next as unknown as TitlePage;
}

/** One author per line in the form. Blank lines are ignored. */
export function setAuthors(page: TitlePage, text: string): TitlePage {
  const authors = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return { ...page, authors };
}

export function authorsText(page: TitlePage): string {
  return page.authors.join("\n");
}

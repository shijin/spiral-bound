import { describe, expect, it } from "vitest";
import type { TitlePage } from "../../core/model/screenplay";
import { authorsText, setAuthors, setTitleField } from "./titlePage";

const empty: TitlePage = { authors: [] };

describe("title page helpers", () => {
  it("sets a field without changing the original", () => {
    const next = setTitleField(empty, "title", "The Last Ferry");
    expect(next.title).toBe("The Last Ferry");
    expect(empty.title).toBeUndefined();
  });

  it("removes a field that is cleared", () => {
    const withTitle = setTitleField(empty, "title", "The Last Ferry");
    const cleared = setTitleField(withTitle, "title", "  ");
    expect("title" in cleared).toBe(false);
  });

  it("reads one author per line and skips blank lines", () => {
    const next = setAuthors(empty, "Meera Nair\n\n  Arjun Das  \n");
    expect(next.authors).toEqual(["Meera Nair", "Arjun Das"]);
    expect(authorsText(next)).toBe("Meera Nair\nArjun Das");
  });

  it("keeps Malayalam text as typed", () => {
    expect(setTitleField(empty, "title", "അവസാന ബോട്ട്").title).toBe("അവസാന ബോട്ട്");
  });
});

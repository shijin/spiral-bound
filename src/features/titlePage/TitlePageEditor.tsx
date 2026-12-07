import type { TitlePage } from "../../core/model/screenplay";
import { authorsText, setAuthors, setTitleField, type TitleField } from "./titlePage";

type Props = {
  value: TitlePage;
  onChange: (next: TitlePage) => void;
};

const inputClass =
  "w-full rounded-md border border-border-strong bg-bg px-2 py-1.5 text-body text-text-primary";

const FIELDS: { field: TitleField; label: string; hint: string; multiline?: boolean }[] = [
  { field: "title", label: "Title", hint: "THE LAST FERRY" },
  { field: "credit", label: "Credit", hint: "Written by" },
  { field: "source", label: "Based on", hint: "Based on the short story by ..." },
  { field: "draftLabel", label: "Draft", hint: "Second draft" },
  { field: "draftDate", label: "Draft date", hint: "7 December 2026" },
  { field: "contact", label: "Contact", hint: "Email, phone", multiline: true },
  { field: "notes", label: "Notes", hint: "Anything else for the cover page", multiline: true },
];

// The title page: a form on the left and a live preview of the printed
// page on the right, laid out the way a script cover usually looks.
export function TitlePageEditor({ value, onChange }: Props) {
  const fieldInput = (f: (typeof FIELDS)[number]) => {
    const common = {
      id: `tp-${f.field}`,
      className: inputClass,
      placeholder: f.hint,
      value: value[f.field] ?? "",
      onChange: (e: { target: { value: string } }) => onChange(setTitleField(value, f.field, e.target.value)),
    };
    return f.multiline ? <textarea rows={3} {...common} /> : <input type="text" {...common} />;
  };

  return (
    <div className="flex flex-wrap justify-center gap-8 bg-bg-sunken p-8">
      <form className="flex w-80 flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        {FIELDS.slice(0, 2).map((f) => (
          <label key={f.field} htmlFor={`tp-${f.field}`} className="flex flex-col gap-1 text-label">
            {f.label}
            {fieldInput(f)}
          </label>
        ))}
        <label htmlFor="tp-authors" className="flex flex-col gap-1 text-label">
          Authors (one per line)
          <textarea
            id="tp-authors"
            rows={2}
            className={inputClass}
            placeholder="Your name"
            defaultValue={authorsText(value)}
            onChange={(e) => onChange(setAuthors(value, e.target.value))}
          />
        </label>
        {FIELDS.slice(2).map((f) => (
          <label key={f.field} htmlFor={`tp-${f.field}`} className="flex flex-col gap-1 text-label">
            {f.label}
            {fieldInput(f)}
          </label>
        ))}
      </form>

      <TitlePagePreview value={value} />
    </div>
  );
}

function TitlePagePreview({ value }: { value: TitlePage }) {
  return (
    <div
      aria-label="Title page preview"
      className="relative flex h-[11in] w-[8.5in] origin-top scale-75 flex-col bg-page font-screenplay text-screenplay text-text-primary shadow"
      style={{ padding: "1in 1in 1in 1.5in", marginBottom: "-2.75in" }}
    >
      <div className="mt-[3in] text-center">
        <div className="uppercase underline">{value.title ?? ""}</div>
        <div className="mt-[24pt]">{value.credit ?? ""}</div>
        <div className="mt-[12pt]">
          {value.authors.map((a) => (
            <div key={a}>{a}</div>
          ))}
        </div>
        {value.source ? <div className="mt-[24pt] whitespace-pre-wrap">{value.source}</div> : null}
      </div>
      <div className="absolute bottom-[1in] left-[1.5in] whitespace-pre-wrap">
        {[value.draftLabel, value.draftDate].filter(Boolean).join("\n")}
        {value.contact ? `\n\n${value.contact}` : ""}
      </div>
    </div>
  );
}

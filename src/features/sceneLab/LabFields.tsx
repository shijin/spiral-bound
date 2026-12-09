import { CHARGE_SUFFIX, type Charge, type LabField } from "./sceneLab";

// One question in the Scene Lab: a text box, a choice, or a value with a + or − charge.

export const fieldClass =
  "w-full resize-none rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary transition-colors [field-sizing:content] focus:border-accent focus:outline-none disabled:opacity-60";

export function Field({
  field,
  answers,
  readOnly,
  onChange,
}: {
  field: LabField;
  answers: Readonly<Record<string, string>>;
  readOnly: boolean;
  onChange: (key: string, value: string) => void;
}) {
  const id = `lab-field-${field.key.replace(/\W/g, "-")}`;
  const value = answers[field.key] ?? "";

  if (field.kind === "choice") {
    return (
      <div role="group" aria-label={field.label} className="flex flex-col gap-1.5">
        <span className="text-caption text-text-secondary">{field.label}</span>
        <div className="flex gap-1.5">
          {field.options.map((option) => {
            const on = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                disabled={readOnly}
                // Pressing the chosen answer again clears it.
                onClick={() => onChange(field.key, on ? "" : option.value)}
                className={
                  "rounded-full border px-3 py-1 text-caption transition-colors disabled:opacity-60 " +
                  (on
                    ? "border-accent bg-accent-subtle font-semibold text-accent"
                    : "border-border-strong text-text-secondary hover:border-accent/60")
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (field.kind === "charge") {
    const chargeKey = field.key + CHARGE_SUFFIX;
    const charge = (answers[chargeKey] ?? "") as Charge;
    const signs: { sign: Charge; label: string; text: string }[] = [
      { sign: "+", label: "Positive", text: "+" },
      { sign: "-", label: "Negative", text: "−" },
    ];
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-caption text-text-secondary">
          {field.label}
        </label>
        <div className="flex gap-1.5">
          <input
            id={id}
            value={value}
            disabled={readOnly}
            placeholder={field.hint}
            onChange={(e) => onChange(field.key, e.target.value)}
            className={fieldClass}
          />
          {signs.map(({ sign, label, text }) => {
            const on = charge === sign;
            return (
              <button
                key={sign}
                type="button"
                aria-label={`${label}: ${field.label}`}
                aria-pressed={on}
                disabled={readOnly}
                onClick={() => onChange(chargeKey, on ? "" : sign)}
                className={
                  "w-9 shrink-0 rounded-lg border text-label font-bold transition-colors disabled:opacity-60 " +
                  (on
                    ? sign === "+"
                      ? "border-success bg-success/10 text-success"
                      : "border-accent bg-accent-subtle text-accent"
                    : "border-border-subtle text-text-tertiary hover:border-border-strong")
                }
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-caption text-text-secondary">
        {field.label}
      </label>
      <textarea
        id={id}
        rows={1}
        value={value}
        disabled={readOnly}
        placeholder={field.hint}
        onChange={(e) => onChange(field.key, e.target.value)}
        className={fieldClass}
      />
    </div>
  );
}

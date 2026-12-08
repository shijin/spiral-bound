import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { CloseIcon } from "../../ui/icons";
import {
  CHARGE_SUFFIX,
  LAB_SECTIONS,
  sceneProgress,
  sectionLetter,
  sectionProgress,
  type Charge,
  type LabField,
  type LabSection,
} from "./sceneLab";

type Props = {
  /** The scene the cursor is in, or null before the script has a scene. */
  scene: SceneCard | null;
  answers: Readonly<Record<string, string>>;
  readOnly?: boolean;
  onChange: (sceneId: string, key: string, value: string) => void;
  onClose: () => void;
  /** Opens the glossary at a term. */
  onOpenGlossary: (term: string) => void;
  /** Whether the loaded glossary has a term. */
  hasTerm: (term: string) => boolean;
  /** True while the panel plays its closing animation. */
  leaving?: boolean;
};

const fieldClass =
  "w-full resize-none rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary transition-colors [field-sizing:content] focus:border-accent focus:outline-none disabled:opacity-60";

// The writer's thinking about the scene they are in, kept beside the page.
// Every answer is the writer's own: nothing here is required, scored or judged.
export function SceneLabPanel({ scene, answers, readOnly = false, onChange, onClose, onOpenGlossary, hasTerm, leaving = false }: Props) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set([LAB_SECTIONS[0]!.id]));
  const toggle = (id: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const progress = sceneProgress(answers);

  return (
    <aside
      role="complementary"
      aria-label="Scene Lab"
      className={
        "flex w-[25rem] shrink-0 flex-col border-l border-border-subtle bg-bg shadow-[-16px_0_40px_-20px_rgb(0_0_0/0.35)] " +
        (leaving ? "pointer-events-none animate-drawer-out" : "animate-drawer-in")
      }
    >
      <div className="border-b border-border-subtle px-4 pt-3.5 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-micro font-bold tracking-widest text-accent uppercase">
              Scene Lab{scene ? ` · Scene ${scene.number || ""}`.trimEnd() : ""}
            </p>
            <h2 className="mt-1 truncate text-h4" title={scene?.heading}>
              {scene ? scene.heading || "Untitled scene" : "No scene yet"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Scene Lab"
            className="rounded-md p-1 text-text-secondary transition-colors hover:bg-bg-sunken"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>
        {scene ? (
          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {progress.started.map((on, i) => (
                <span
                  key={i}
                  className={"h-[3px] flex-1 rounded-full transition-colors " + (on ? "bg-accent" : "bg-border-strong")}
                />
              ))}
            </div>
            <span data-testid="lab-progress" className="text-caption text-text-tertiary tabular-nums">
              {progress.count} of {progress.total} started
            </span>
          </div>
        ) : null}
      </div>

      {!scene ? (
        <p className="p-4 text-meta text-text-secondary">
          Write a scene heading, then put the cursor in that scene to think about it here.
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3">
          <p className="px-1 text-caption text-text-tertiary">
            Questions to think with, for this scene. Answer any, in any order, or none.
          </p>
          {LAB_SECTIONS.map((section, index) => (
            <Section
              key={section.id}
              section={section}
              letter={sectionLetter(index)}
              expanded={open.has(section.id)}
              onToggle={() => toggle(section.id)}
              answers={answers}
              readOnly={readOnly}
              onChange={(key, value) => onChange(scene.id, key, value)}
              term={section.terms.find(hasTerm) ?? null}
              onOpenGlossary={onOpenGlossary}
            />
          ))}
        </div>
      )}
    </aside>
  );
}

function Section({
  section,
  letter,
  expanded,
  onToggle,
  answers,
  readOnly,
  onChange,
  term,
  onOpenGlossary,
}: {
  section: LabSection;
  letter: string;
  expanded: boolean;
  onToggle: () => void;
  answers: Readonly<Record<string, string>>;
  readOnly: boolean;
  onChange: (key: string, value: string) => void;
  term: string | null;
  onOpenGlossary: (term: string) => void;
}) {
  const { answered, total } = sectionProgress(answers, section);
  const bodyId = `lab-${section.id}`;
  return (
    <section
      aria-label={section.title}
      className="rounded-xl border border-border-subtle bg-bg-elevated transition-colors hover:border-border-strong"
    >
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span
            aria-hidden="true"
            className="grid size-5 shrink-0 place-items-center rounded-md bg-accent-subtle text-micro font-bold text-accent"
          >
            {letter}
          </span>
          <span className="flex-1 truncate text-label font-semibold">{section.title}</span>
          <span className={"text-caption " + (answered > 0 ? "text-success" : "text-text-tertiary")}>
            {answered === 0 ? "Not started" : answered === total ? "All answered" : `${answered} of ${total}`}
          </span>
        </button>
        {term ? (
          <button
            type="button"
            aria-label={`What is ${term.trim()}?`}
            title={`Open "${term.trim()}" in the glossary`}
            onClick={() => onOpenGlossary(term)}
            className="grid size-5 shrink-0 place-items-center rounded-full border border-border-strong text-micro text-text-secondary transition-colors hover:border-accent hover:text-accent"
          >
            ?
          </button>
        ) : null}
      </div>
      {expanded ? (
        <div id={bodyId} className="flex animate-reveal flex-col gap-3 border-t border-border-subtle px-3 pt-2.5 pb-3">
          {section.intro ? <p className="text-caption text-text-tertiary">{section.intro}</p> : null}
          {section.fields.map((field) => (
            <Field key={field.key} field={field} answers={answers} readOnly={readOnly} onChange={onChange} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function Field({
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

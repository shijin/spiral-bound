import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { CloseIcon } from "../../ui/icons";
import type { CurrentLineInfo } from "../../editor/ScriptEditor";
import { Field } from "./LabFields";
import { LINE_FLAGS } from "./lineFlags";
import { MomentumBody, type MomentumProps } from "./MomentumBody";
import { THEME_MARK, THEME_MARKS } from "../story/theme";
import { LAB_SECTIONS, sceneProgress, sectionLetter, sectionProgress, type LabSection, type SceneLabEntry } from "./sceneLab";

type Props = {
  /** The scene the cursor is in, or null before the script has a scene. */
  scene: SceneCard | null;
  entry: SceneLabEntry | undefined;
  readOnly?: boolean;
  onChange: (sceneId: string, key: string, value: string) => void;
  /** Who is in the scene, and the writer's notes on them. */
  momentum: Omit<MomentumProps, "entry" | "readOnly" | "sceneId">;
  onClose: () => void;
  /** Opens the glossary at a term. */
  onOpenGlossary: (term: string) => void;
  /** Whether the loaded glossary has a term. */
  hasTerm: (term: string) => boolean;
  /** The line the cursor is in, for flagging. */
  line: CurrentLineInfo | null;
  /** The flags on that line. */
  lineFlags: readonly string[];
  onFlag: (lineId: string, key: string, on: boolean) => void;
  /** True while the panel plays its closing animation. */
  leaving?: boolean;
};


// The writer's thinking about the scene they are in, kept beside the page.
// Every answer is the writer's own: nothing here is required, scored or judged.
export function SceneLabPanel({
  scene,
  entry,
  readOnly = false,
  onChange,
  momentum,
  onClose,
  onOpenGlossary,
  hasTerm,
  line,
  lineFlags,
  onFlag,
  leaving = false,
}: Props) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set([LAB_SECTIONS[0]!.id]));
  const toggle = (id: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const progress = sceneProgress(entry);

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
          <StoryStrip answers={entry?.answers ?? {}} readOnly={readOnly} onChange={(key, value) => onChange(scene.id, key, value)} />
          {LAB_SECTIONS.map((section, index) => (
            <Section
              key={section.id}
              section={section}
              letter={sectionLetter(index)}
              expanded={open.has(section.id)}
              onToggle={() => toggle(section.id)}
              entry={entry}
              readOnly={readOnly}
              onChange={(key, value) => onChange(scene.id, key, value)}
              momentum={{ ...momentum, entry, readOnly, sceneId: scene.id }}
              term={section.terms.find(hasTerm) ?? null}
              onOpenGlossary={onOpenGlossary}
            />
          ))}
        </div>
      )}
      {scene && line && line.type !== "sceneHeading" && line.text.trim() ? (
        <LineFlagsCard
          line={line}
          flags={lineFlags}
          readOnly={readOnly}
          onFlag={onFlag}
          term={LINE_TERMS.find(hasTerm) ?? null}
          onOpenGlossary={onOpenGlossary}
        />
      ) : null}
    </aside>
  );
}

function Section({
  section,
  letter,
  expanded,
  onToggle,
  entry,
  readOnly,
  onChange,
  momentum,
  term,
  onOpenGlossary,
}: {
  section: LabSection;
  letter: string;
  expanded: boolean;
  onToggle: () => void;
  entry: SceneLabEntry | undefined;
  readOnly: boolean;
  onChange: (key: string, value: string) => void;
  momentum: MomentumProps;
  term: string | null;
  onOpenGlossary: (term: string) => void;
}) {
  const { answered, total } = sectionProgress(entry, section);
  const status =
    answered === 0
      ? "Not started"
      : section.kind === "momentum"
        ? `${answered} ${answered === 1 ? "character" : "characters"}`
        : answered === total
          ? "All answered"
          : `${answered} of ${total}`;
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
            {status}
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
          {section.kind === "momentum" ? (
            <MomentumBody {...momentum} fields={section.fields} />
          ) : (
            section.fields.map((field) => (
              <Field
                key={field.key}
                field={field}
                answers={entry?.answers ?? {}}
                readOnly={readOnly}
                onChange={onChange}
              />
            ))
          )}
        </div>
      ) : null}
    </section>
  );
}

const LINE_TERMS = ["Earning Every Word", "Subtext"];

// Flags for the line the cursor is in, kept at the foot of the panel while writing.
function LineFlagsCard({
  line,
  flags,
  readOnly,
  onFlag,
  term,
  onOpenGlossary,
}: {
  line: CurrentLineInfo;
  flags: readonly string[];
  readOnly: boolean;
  onFlag: (lineId: string, key: string, on: boolean) => void;
  term: string | null;
  onOpenGlossary: (term: string) => void;
}) {
  return (
    <section
      aria-label="This line"
      className="shrink-0 border-t border-border-subtle bg-bg-elevated px-4 pt-2.5 pb-3 shadow-[0_-12px_24px_-16px_rgb(0_0_0/0.4)]"
    >
      <div className="flex items-center gap-2">
        <h3 className="text-micro font-bold tracking-widest text-text-secondary uppercase">This line</h3>
        <span className="min-w-0 flex-1 truncate text-caption text-text-tertiary" title={line.text}>
          {line.speaker ? <b className="font-semibold text-text-secondary">{line.speaker}: </b> : null}
          {line.text}
        </span>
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
      <div role="group" aria-label="Flags for this line" className="mt-2 flex flex-wrap gap-1">
        {LINE_FLAGS.map((flag) => {
          const on = flags.includes(flag.key);
          return (
            <button
              key={flag.key}
              type="button"
              aria-pressed={on}
              disabled={readOnly}
              onClick={() => onFlag(line.id, flag.key, !on)}
              className={
                "rounded-full border px-2 py-0.5 text-caption transition-colors disabled:opacity-60 " +
                (on
                  ? "border-accent bg-accent-subtle font-semibold text-accent"
                  : "border-border-subtle text-text-secondary hover:border-accent/60")
              }
            >
              {flag.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-micro text-text-tertiary">A flag is only a note. It never changes the script.</p>
    </section>
  );
}

/**
 * Where the scene sits in the whole story. Kept with the scene's answers,
 * but not a lettered section, so it is not counted in the progress.
 */
function StoryStrip(props: {
  answers: Readonly<Record<string, string>>;
  readOnly: boolean;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <section aria-label="This scene in the story" className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2.5">
      <Field
        field={{ key: THEME_MARK, kind: "choice", label: "Theme in this scene", options: THEME_MARKS }}
        answers={props.answers}
        readOnly={props.readOnly}
        onChange={props.onChange}
      />
    </section>
  );
}

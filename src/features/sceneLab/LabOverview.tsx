import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import { filterRows, sectionCounts, type OverviewFilter, type OverviewRow, type ValueNote } from "./overview";
import { LAB_SECTIONS, sectionLetter } from "./sceneLab";

type Props = {
  /** The scenes as the editor last laid them out, or null before it has. */
  cards: readonly SceneCard[] | null;
  rows: readonly OverviewRow[];
  /** Goes to the scene in the script, with the Scene Lab open beside it. */
  onOpenScene: (sceneId: string) => void;
};

const FILTERS: { value: OverviewFilter; label: string }[] = [
  { value: "all", label: "All scenes" },
  { value: "started", label: "Started" },
  { value: "notStarted", label: "Not started" },
];

const PLACE_COLOUR: Record<SceneCard["place"], string> = {
  int: "bg-scene-int",
  ext: "bg-scene-ext",
  other: "bg-scene-other",
};

function chargeClass(charge: ValueNote["charge"]): string {
  if (charge === "+") return "border-success bg-success/15 text-success";
  if (charge === "-") return "border-accent bg-accent-subtle text-accent";
  return "border-border-subtle bg-bg-sunken text-text-tertiary";
}

const chargeText = (charge: ValueNote["charge"]) => (charge === "+" ? "+" : charge === "-" ? "−" : "");
const chargeWord = (charge: ValueNote["charge"]) =>
  charge === "+" ? "positive" : charge === "-" ? "negative" : "no charge";

// Every scene's Scene Lab notes side by side, to see where the writer has
// thought things through and where not yet. Only the writer's own answers and
// counts of them: no scores, no ranking, nothing marked good or bad.
export function LabOverview({ cards, rows, onOpenScene }: Props) {
  const [filter, setFilter] = useState<OverviewFilter>("all");
  const startedScenes = rows.filter((r) => r.count > 0).length;
  const shown = filterRows(rows, filter);
  const perSection = sectionCounts(rows);
  const hasValues = rows.some((r) => r.opens.charge || r.closes.charge);

  return (
    <div className="px-7 py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-h1">Scene Lab</h2>
          <p className="mt-1 text-meta text-text-secondary">
            Your notes on every scene, side by side.{" "}
            <span data-testid="lab-scenes-started">
              {startedScenes} of {rows.length} {rows.length === 1 ? "scene" : "scenes"} started.
            </span>
          </p>
        </div>
        <div role="group" aria-label="Show" className="flex gap-1 rounded-lg border border-border-subtle bg-bg-sunken p-1">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={
                "rounded-md px-3 py-1 text-caption font-semibold transition-colors " +
                (filter === value ? "bg-bg-elevated text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary")
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {cards === null ? (
        <p className="text-meta text-text-secondary">Reading the script…</p>
      ) : rows.length === 0 ? (
        <p className="text-meta text-text-secondary">Write a scene heading in the script, and the scene appears here.</p>
      ) : (
        <>
          {hasValues ? <ValueStrip rows={rows} onOpenScene={onOpenScene} /> : null}

          <div className="overflow-x-auto rounded-xl border border-border-subtle bg-bg-elevated">
            <table className="w-full border-collapse text-left text-meta">
              <caption className="sr-only">Scene Lab notes for each scene</caption>
              <thead>
                <tr className="border-b border-border-subtle text-caption text-text-tertiary">
                  <th scope="col" className="w-12 px-3 py-2.5 font-semibold">
                    #
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Scene
                  </th>
                  <th scope="col" className="w-14 px-2 py-2.5 text-right font-semibold">
                    Page
                  </th>
                  {LAB_SECTIONS.map((section, i) => (
                    <th
                      key={section.id}
                      scope="col"
                      title={`${section.title}: started in ${perSection[i]} of ${rows.length}`}
                      className="w-9 px-1 py-2.5 text-center font-bold"
                    >
                      <span aria-hidden="true">{sectionLetter(i)}</span>
                      <span className="sr-only">{section.title}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Value
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Momentum
                  </th>
                  <th scope="col" className="w-16 px-2 py-2.5 text-right font-semibold">
                    Flags
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <Row key={row.card.id} row={row} onOpenScene={onOpenScene} />
                ))}
              </tbody>
            </table>
            {shown.length === 0 ? (
              <p className="px-4 py-5 text-meta text-text-secondary">
                {filter === "started" ? "No scene started yet." : "Every scene has been started."}
              </p>
            ) : null}
          </div>

          <p className="mt-3 text-caption text-text-tertiary">
            {LAB_SECTIONS.map((s, i) => `${sectionLetter(i)} ${s.title}`).join(" · ")}. Flags counts the lines you
            flagged in the scene.
          </p>
        </>
      )}
    </div>
  );
}

function Row({ row, onOpenScene }: { row: OverviewRow; onOpenScene: (sceneId: string) => void }) {
  const { card } = row;
  return (
    <tr data-testid="lab-row" className="border-b border-border-subtle last:border-b-0 hover:bg-bg-sunken/60">
      <td className="px-3 py-2 text-text-tertiary tabular-nums">{card.number}</td>
      <td className="max-w-80 px-3 py-2">
        <button
          type="button"
          onClick={() => onOpenScene(card.id)}
          title="Open this scene with the Scene Lab"
          className="flex max-w-full items-center gap-2 text-left font-semibold transition-colors hover:text-accent"
        >
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${PLACE_COLOUR[card.place]}`} />
          <span className="truncate">{card.heading}</span>
        </button>
      </td>
      <td className="px-2 py-2 text-right text-text-tertiary tabular-nums">{card.page ?? ""}</td>
      {LAB_SECTIONS.map((section, i) => {
        const on = row.started[i] ?? false;
        return (
          <td key={section.id} className="px-1 py-2 text-center">
            <span
              data-testid={`lab-cell-${section.id}`}
              data-started={on}
              title={`${section.title}: ${on ? "started" : "not started"}`}
              className={
                "inline-block size-2.5 rounded-full " + (on ? "bg-accent" : "border border-border-strong bg-transparent")
              }
            />
            <span className="sr-only">{on ? "Started" : "Not started"}</span>
          </td>
        );
      })}
      <td className="px-3 py-2">
        <ValueCell opens={row.opens} closes={row.closes} />
      </td>
      <td className="max-w-56 truncate px-3 py-2 text-text-secondary" title={row.momentum.join(", ")}>
        {row.momentum.length > 0 ? row.momentum.map(titleCase).join(", ") : <span className="text-text-tertiary">·</span>}
      </td>
      <td data-testid="lab-flags" className="px-2 py-2 text-right tabular-nums text-text-secondary">
        {row.flaggedLines > 0 ? row.flaggedLines : <span className="text-text-tertiary">·</span>}
      </td>
    </tr>
  );
}

function ValueCell({ opens, closes }: { opens: ValueNote; closes: ValueNote }) {
  if (!opens.text && !opens.charge && !closes.text && !closes.charge) {
    return <span className="text-text-tertiary">·</span>;
  }
  return (
    <span data-testid="lab-value" className="flex items-center gap-1.5 whitespace-nowrap">
      <ValueNoteView note={opens} which="Opens on" />
      <span aria-hidden="true" className="text-text-tertiary">
        →
      </span>
      <ValueNoteView note={closes} which="Closes on" />
    </span>
  );
}

function ValueNoteView({ note, which }: { note: ValueNote; which: string }) {
  return (
    <span className="flex items-center gap-1" title={`${which}: ${note.text || "nothing written"}, ${chargeWord(note.charge)}`}>
      {note.charge ? (
        <span
          aria-label={chargeWord(note.charge)}
          className={`grid size-4.5 place-items-center rounded border text-micro font-bold ${chargeClass(note.charge)}`}
        >
          {chargeText(note.charge)}
        </span>
      ) : null}
      <span className="max-w-24 truncate">{note.text || <span className="text-text-tertiary">…</span>}</span>
    </span>
  );
}

// The plus and minus of each scene, across the script, as the writer marked them.
function ValueStrip({ rows, onOpenScene }: { rows: readonly OverviewRow[]; onOpenScene: (sceneId: string) => void }) {
  return (
    <section aria-label="Scene values across the script" className="mb-4 rounded-xl border border-border-subtle bg-bg-elevated p-4">
      <h3 className="mb-2.5 flex justify-between text-caption font-bold tracking-widest text-text-secondary uppercase">
        Scene values
        <span className="font-normal tracking-normal text-text-tertiary normal-case">Top: opens on · bottom: closes on</span>
      </h3>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {rows.map((row) => (
          <button
            key={row.card.id}
            type="button"
            data-testid="value-strip-scene"
            onClick={() => onOpenScene(row.card.id)}
            title={`Scene ${row.card.number}: opens ${chargeWord(row.opens.charge)}, closes ${chargeWord(row.closes.charge)}`}
            aria-label={`Scene ${row.card.number}: opens ${chargeWord(row.opens.charge)}, closes ${chargeWord(row.closes.charge)}`}
            className="flex w-6 shrink-0 flex-col items-center gap-0.5 rounded-md p-0.5 transition-colors hover:bg-bg-sunken"
          >
            <span className={`grid h-4 w-full place-items-center rounded-sm border text-micro font-bold ${chargeClass(row.opens.charge)}`}>
              {chargeText(row.opens.charge)}
            </span>
            <span className={`grid h-4 w-full place-items-center rounded-sm border text-micro font-bold ${chargeClass(row.closes.charge)}`}>
              {chargeText(row.closes.charge)}
            </span>
            <span className="text-micro text-text-tertiary tabular-nums">{row.card.number}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function titleCase(name: string): string {
  return name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

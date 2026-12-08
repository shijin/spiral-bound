import { useState } from "react";
import type { SceneCard } from "../../editor/scenes/sceneList";
import type { ScriptOutline } from "../../editor/ScriptEditor";
import { CloseIcon } from "../../ui/icons";
import { usePresence } from "../../ui/usePresence";
import {
  ACT_NAMES,
  actAt,
  actBands,
  pegNoteFor,
  percentAt,
  pinnedPercents,
  timelinePositions,
  type Act,
  type PegNote,
  type TentPeg,
} from "./tentPegs";

type Props = {
  /** The mentor's pegs, or null when no file with a Tent Pegs sheet is loaded. */
  pegs: readonly TentPeg[] | null;
  notes: readonly PegNote[];
  outline: ScriptOutline | null;
  readOnly: boolean;
  onChange: (peg: string, change: { outline?: string; sceneId?: string | null }) => void;
  onGoToScene: (sceneId: string) => void;
  /** Opens the glossary, at a term when one is given. */
  onOpenGlossary: (term?: string) => void;
  hasTerm: (term: string) => boolean;
};

// The three columns follow the mentor's diagram: Act 2 holds both halves.
const COLUMNS: { title: string; acts: readonly Act[] }[] = [
  { title: "Act 1 · Setup", acts: ["1"] },
  { title: "Act 2 · Conflict", acts: ["2A", "2B"] },
  { title: "Act 3 · Resolution", acts: ["3"] },
];

const fieldClass =
  "w-full rounded-lg border border-border-subtle bg-bg-sunken px-2.5 py-2 text-meta text-text-primary placeholder:text-text-tertiary transition-colors focus:border-accent focus:outline-none disabled:opacity-60";

/** Where a pinned peg really falls, as a page and a share of the script. */
type Placed = { card: SceneCard; page: number | null; percent: number | null };

function placedAt(note: PegNote | null, outline: ScriptOutline | null): Placed | null {
  if (!note?.sceneId || !outline) return null;
  const card = outline.cards.find((c) => c.id === note.sceneId);
  if (!card) return null;
  const page = card.page ?? null;
  return { card, page, percent: page === null ? null : percentAt(page, outline.totalPages) };
}

// The tent peg structure for this script: a timeline of where the pegs fall,
// and a card for each where the writer outlines it and pins it to a scene.
export function StructurePanel(props: Props) {
  const { pegs, notes, outline } = props;
  const [shown, setShown] = useState<string | null>(null);
  const shownPeg = pegs?.find((p) => p.name === shown) ?? null;
  const drawer = usePresence(shownPeg !== null);
  // Keep the last peg on screen while the drawer closes.
  const [lastShown, setLastShown] = useState<TentPeg | null>(null);
  if (shownPeg && shownPeg !== lastShown) setLastShown(shownPeg);
  const explained = shownPeg ?? lastShown;

  if (!pegs) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-start gap-3 p-10 text-body text-text-secondary">
        <h2 className="text-h2 text-text-primary">Structure</h2>
        <p>
          The tent peg structure comes from your mentor's glossary file. Load the file that has a "Tent Pegs" sheet in
          the Glossary, and the pegs appear here.
        </p>
        <button
          type="button"
          className="rounded-lg bg-primary px-3 py-2 text-label font-semibold text-on-primary transition-colors hover:bg-primary-hover"
          onClick={() => props.onOpenGlossary()}
        >
          Open the Glossary
        </button>
      </div>
    );
  }

  const placed = new Map(pegs.map((p) => [p.name, placedAt(pegNoteFor(notes, p.name), outline)]));
  const placedCount = [...placed.values()].filter(Boolean).length;
  const herePercent = outline && outline.totalPages > 0 ? percentAt(outline.currentPage, outline.totalPages) : null;
  // The guide gives the order of the pegs; the writer's pins say where they fall.
  const positions = timelinePositions(
    pegs,
    pinnedPercents(pegs, notes, (id) => outline?.cards.find((c) => c.id === id)?.page, outline?.totalPages ?? 0),
  );
  const bands = actBands(pegs, positions);

  return (
    <div className="relative flex min-h-full">
      <div className="min-w-0 flex-1 px-7 py-6">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-h1">Structure</h2>
            <p className="mt-1 text-meta text-text-secondary">
              Outline each tent peg and pin it to a scene, before, during or after writing.{" "}
              <span data-testid="pegs-placed">
                {placedCount} of {pegs.length} placed.
              </span>
            </p>
          </div>
          {herePercent !== null ? (
            <span className="rounded-full border border-border-subtle bg-bg-elevated px-3 py-1 text-caption text-text-secondary">
              You are in <b className="text-text-primary">{ACT_NAMES[actAt(herePercent, bands)]}</b>, {herePercent}% in
            </span>
          ) : null}
        </div>

        <Timeline
          pegs={pegs}
          placed={placed}
          positions={positions}
          bands={bands}
          herePercent={herePercent}
          onPick={setShown}
        />

        <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
          {COLUMNS.map((column) => {
            const inColumn = pegs.filter((p) => column.acts.includes(p.act));
            if (inColumn.length === 0) return null;
            const done = inColumn.filter((p) => placed.get(p.name)).length;
            return (
              <section key={column.title} aria-label={column.title} className="flex flex-col gap-2.5">
                <h3 className="flex justify-between px-1 text-caption font-bold tracking-widest text-text-secondary uppercase">
                  {column.title}
                  <span className="font-normal tracking-normal text-text-tertiary normal-case">
                    {done} of {inColumn.length}
                  </span>
                </h3>
                {inColumn.map((peg) => (
                  <PegCard
                    key={peg.name}
                    number={pegs.indexOf(peg) + 1}
                    peg={peg}
                    note={pegNoteFor(notes, peg.name)}
                    placed={placed.get(peg.name) ?? null}
                    cards={outline?.cards ?? []}
                    selected={shown === peg.name}
                    readOnly={props.readOnly}
                    onChange={(change) => props.onChange(peg.name, change)}
                    onExplain={() => setShown((s) => (s === peg.name ? null : peg.name))}
                    onGoToScene={props.onGoToScene}
                  />
                ))}
              </section>
            );
          })}
        </div>
      </div>

      {drawer.mounted && explained ? (
        <aside
          // Said outright: inside the page area, some browsers would not treat an aside as a side panel.
          role="complementary"
          aria-label={`About ${explained.name}`}
          className={
            "sticky top-0 flex h-[calc(100vh-7.5rem)] w-80 shrink-0 flex-col gap-3 overflow-auto border-l border-border-subtle bg-bg p-5 shadow-[-16px_0_40px_-20px_rgb(0_0_0/0.35)] " +
            (drawer.leaving ? "pointer-events-none animate-drawer-out" : "animate-drawer-in")
          }
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-micro font-bold tracking-widest text-accent uppercase">
                Tent peg {pegs.indexOf(explained) + 1} · {ACT_NAMES[explained.act]}
              </p>
              <h3 className="mt-1 text-h3">{explained.name}</h3>
              <p className="text-caption text-text-tertiary">
                {pegs.indexOf(explained) > 0 ? `Comes after ${pegs[pegs.indexOf(explained) - 1]!.name}` : "Where the story opens"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close"
              className="rounded-md p-1 text-text-secondary transition-colors hover:bg-bg-sunken"
              onClick={() => setShown(null)}
            >
              <CloseIcon />
            </button>
          </div>
          <p className="text-meta whitespace-pre-line text-text-secondary">{explained.meaning || "No explanation in the file yet."}</p>
          {explained.terms.length > 0 ? (
            <div className="border-t border-border-subtle pt-3">
              <p className="mb-2 text-caption text-text-tertiary">In the glossary</p>
              <div className="flex flex-wrap gap-1.5">
                {explained.terms.map((term) => (
                  <button
                    key={term}
                    type="button"
                    disabled={!props.hasTerm(term)}
                    className="rounded-full border border-border-strong px-2.5 py-1 text-caption transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
                    onClick={() => props.onOpenGlossary(term)}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}

function Timeline(props: {
  pegs: readonly TentPeg[];
  placed: ReadonlyMap<string, Placed | null>;
  positions: readonly number[];
  bands: readonly { act: Act; from: number; to: number }[];
  herePercent: number | null;
  onPick: (name: string) => void;
}) {
  const { pegs, placed, positions, herePercent } = props;
  // Each label gets the lowest post height free of close neighbours, so labels never overlap.
  const TIERS = [24, 60, 96, 132];
  const tierOf = new Map<number, number>();
  pegs
    .map((_, i) => i)
    .sort((a, b) => positions[a]! - positions[b]!)
    .forEach((i) => {
      const near = [...tierOf].filter(([j]) => Math.abs(positions[j]! - positions[i]!) < 9).map(([, t]) => t);
      tierOf.set(i, TIERS.findIndex((_, t) => !near.includes(t)) === -1 ? 0 : TIERS.findIndex((_, t) => !near.includes(t)));
    });
  return (
    <div
      role="img"
      aria-label="Tent peg timeline"
      className="relative h-64 rounded-2xl border border-border-subtle bg-bg-elevated px-6 shadow-lg shadow-black/10"
    >
      <div className="absolute inset-x-6 top-0 bottom-0">
        {/* The script, start to end, lit up to where the cursor is. */}
        <div className="absolute inset-x-0 top-44 h-[3px] rounded-full bg-border-strong">
          {herePercent !== null ? (
            <div
              className="h-full rounded-full bg-accent shadow-[0_0_10px] shadow-accent/60 transition-[width] duration-500 ease-(--ease-out-soft)"
              style={{ width: `${herePercent}%` }}
            />
          ) : null}
        </div>

        {pegs.map((peg, i) => {
          const at = placed.get(peg.name);
          const x = positions[i] ?? peg.position;
          const filled = Boolean(at);
          const tall = TIERS[tierOf.get(i) ?? 0]!;
          return (
            <button
              key={peg.name}
              type="button"
              aria-label={`${peg.name}${at?.page ? `, page ${at.page}` : ""}`}
              onClick={() => props.onPick(peg.name)}
              className="group absolute bottom-[4.9rem] flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${x}%` }}
            >
              <span
                className={
                  "mb-1.5 w-24 text-center text-micro leading-tight font-semibold tracking-wide uppercase transition-colors group-hover:text-accent " +
                  // Labels at the very ends lean inwards, so they stay inside the box.
                  (x < 5 ? "translate-x-8 " : x > 95 ? "-translate-x-8 " : "") +
                  (filled ? "text-text-primary" : "text-text-tertiary")
                }
              >
                {peg.name}
                <span className="block font-normal tracking-normal text-text-tertiary normal-case">
                  {at?.page ? `p. ${at.page}` : "not pinned"}
                </span>
              </span>
              <span
                className={"w-0.5 rounded-full " + (filled ? "bg-gradient-to-b from-accent to-accent/30" : "bg-border-strong")}
                style={{ height: tall }}
              />
              <span
                className={
                  "-mb-1.5 size-3 rounded-full border-2 transition-transform group-hover:scale-125 " +
                  (filled ? "border-accent bg-accent shadow-[0_0_10px] shadow-accent" : "border-border-strong bg-bg-elevated")
                }
              />
            </button>
          );
        })}

        {herePercent !== null ? (
          <div className="absolute top-[10.25rem] -ml-px h-5 w-0.5 rounded-full bg-text-primary" style={{ left: `${herePercent}%` }}>
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-text-primary px-1.5 text-micro font-bold whitespace-nowrap text-bg">
              You are here
            </span>
          </div>
        ) : null}

        {props.bands.map((band) => (
          <div
            key={band.act}
            className="absolute top-48 flex h-8 items-end justify-center border-t border-border-strong text-micro font-bold tracking-widest text-text-tertiary uppercase"
            style={{ left: `calc(${band.from}% + 4px)`, width: `calc(${band.to - band.from}% - 8px)` }}
          >
            <span className="text-accent">{ACT_NAMES[band.act]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PegCard(props: {
  number: number;
  peg: TentPeg;
  note: PegNote | null;
  placed: Placed | null;
  cards: readonly SceneCard[];
  selected: boolean;
  readOnly: boolean;
  onChange: (change: { outline?: string; sceneId?: string | null }) => void;
  onExplain: () => void;
  onGoToScene: (sceneId: string) => void;
}) {
  const { peg, note, placed } = props;
  return (
    <article
      data-testid="peg-card"
      aria-label={peg.name}
      className={
        "rounded-2xl border bg-bg-elevated p-3.5 transition-all duration-200 ease-(--ease-out-soft) hover:-translate-y-px hover:shadow-lg hover:shadow-black/15 " +
        (props.selected ? "border-accent/60 shadow-[0_0_0_3px] shadow-accent/15" : "border-border-subtle")
      }
    >
      <div className="flex items-center gap-2">
        <span
          className={
            "grid size-5 shrink-0 place-items-center rounded-full text-micro font-bold " +
            (placed ? "bg-accent text-on-primary" : "bg-bg-sunken text-text-secondary")
          }
        >
          {props.number}
        </span>
        <h4 className="flex-1 text-label font-semibold">{peg.name}</h4>
        <button
          type="button"
          aria-label={`What is ${peg.name}?`}
          aria-pressed={props.selected}
          className={
            "grid size-5 place-items-center rounded-full border text-micro transition-colors hover:border-accent hover:text-accent " +
            (props.selected ? "border-accent text-accent" : "border-border-strong text-text-secondary")
          }
          onClick={props.onExplain}
        >
          ?
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <select
          aria-label={`Scene for ${peg.name}`}
          disabled={props.readOnly}
          className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-bg-sunken px-2 py-1.5 text-caption text-text-primary focus:border-accent focus:outline-none disabled:opacity-60"
          value={note?.sceneId ?? ""}
          onChange={(e) => props.onChange({ sceneId: e.target.value || null })}
        >
          <option value="">Not pinned to a scene</option>
          {props.cards.map((c) => (
            <option key={c.id} value={c.id}>
              {c.number ? `${c.number}. ` : ""}
              {c.heading}
              {c.page ? ` (p. ${c.page})` : ""}
            </option>
          ))}
        </select>
        {placed ? (
          <button
            type="button"
            className="shrink-0 rounded-lg px-2 py-1.5 text-caption text-accent transition-colors hover:bg-accent-subtle"
            onClick={() => props.onGoToScene(placed.card.id)}
          >
            Go to scene
          </button>
        ) : null}
      </div>
      {placed?.percent != null ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-caption text-success">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          Page {placed.page}, {placed.percent}% into the script
        </p>
      ) : null}

      <textarea
        aria-label={`What happens at ${peg.name}`}
        placeholder="What happens here in your story?"
        disabled={props.readOnly}
        rows={2}
        className={`${fieldClass} mt-2.5 resize-none [field-sizing:content]`}
        value={note?.outline ?? ""}
        onChange={(e) => props.onChange({ outline: e.target.value })}
      />
    </article>
  );
}

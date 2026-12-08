// A small dark label that appears under a button after a short hover, or at
// once when the button is reached with the keyboard. The button keeps its own
// aria-label, so screen readers never depend on this.
//
// The button needs the classes "group/tip relative".
export function Tip({ label, keys, align = "center" }: { label: string; keys?: string; align?: "center" | "end" }) {
  const place = align === "end" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span
      aria-hidden="true"
      className={
        "pointer-events-none absolute top-full z-30 mt-2 flex items-center gap-2 rounded-lg border border-white/10 bg-black px-2.5 py-1.5 text-caption font-medium whitespace-nowrap text-white opacity-0 shadow-xl transition-[opacity,translate] duration-150 " +
        "-translate-y-1 group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-hover/tip:delay-300 group-focus-visible/tip:translate-y-0 group-focus-visible/tip:opacity-100 " +
        place
      }
    >
      {label}
      {keys ? (
        <kbd className="rounded border border-white/15 bg-white/10 px-1.5 font-sans text-micro text-white/70">{keys}</kbd>
      ) : null}
    </span>
  );
}

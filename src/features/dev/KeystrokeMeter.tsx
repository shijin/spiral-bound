import { useEffect, useState } from "react";

type Stats = { count: number; median: number; p95: number; max: number };

const EMPTY: Stats = { count: 0, median: 0, p95: 0, max: 0 };
const KEEP = 200;

// Speed test readout (P1.5). For each key pressed in the page it measures
// the time until the browser has drawn the next frame, which is roughly
// what the writer feels. The target is under 16 ms. Temporary.
export function KeystrokeMeter({ elementCount }: { elementCount: number }) {
  const [stats, setStats] = useState<Stats>(EMPTY);
  const [loadMs] = useState(() => Math.round(performance.now()));

  useEffect(() => {
    const samples: number[] = [];
    const onKey = (e: KeyboardEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest(".sp-page")) return;
      const t0 = performance.now();
      requestAnimationFrame(() => {
        // The frame callback runs before paint; the timeout lands just after.
        setTimeout(() => {
          samples.push(performance.now() - t0);
          if (samples.length > KEEP) samples.shift();
          const sorted = [...samples].sort((a, b) => a - b);
          const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
          setStats({ count: samples.length, median: at(0.5), p95: at(0.95), max: sorted[sorted.length - 1] ?? 0 });
        }, 0);
      });
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  const tone = stats.p95 < 16 ? "text-success" : stats.p95 < 33 ? "text-warning" : "text-error";

  return (
    <div className="fixed right-3 bottom-3 z-20 rounded-md border border-border-strong bg-bg-elevated p-3 text-caption shadow">
      <div className="font-semibold">Speed test</div>
      <div>{elementCount.toLocaleString()} elements, loaded in {loadMs.toLocaleString()} ms</div>
      <div>Keys measured: {stats.count}</div>
      <div>
        Typical: {stats.median.toFixed(1)} ms · <span className={tone}>95%: {stats.p95.toFixed(1)} ms</span> · Worst: {stats.max.toFixed(1)} ms
      </div>
    </div>
  );
}

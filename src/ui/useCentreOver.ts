import { useLayoutEffect, useState } from "react";

/**
 * Where, inside the top bar, the toolbar should sit so that it is centred over
 * the page area below, without running into the title on the left or the
 * buttons on the right. Returns a left offset in pixels, or null until measured.
 */
export function useCentreOver(
  bar: HTMLElement | null,
  area: HTMLElement | null,
  item: HTMLElement | null,
  left: HTMLElement | null,
  right: HTMLElement | null,
): number | null {
  const [x, setX] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!bar || !area || !item) return;
    const gap = 16;
    const measure = () => {
      const b = bar.getBoundingClientRect();
      const a = area.getBoundingClientRect();
      const half = item.offsetWidth / 2;
      const min = (left ? left.getBoundingClientRect().right - b.left : 0) + gap + half;
      const max = (right ? right.getBoundingClientRect().left - b.left : b.width) - gap - half;
      const want = a.left + a.width / 2 - b.left;
      setX(Math.round(max < min ? (min + max) / 2 : Math.min(Math.max(want, min), max)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const el of [bar, area, item, left, right]) if (el) watch.observe(el);
    return () => watch.disconnect();
  }, [bar, area, item, left, right]);

  return x;
}

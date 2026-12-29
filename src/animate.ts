// Values that change over time. Pure functions, so the preview and the export always agree.

export const EASES = ["linear", "in", "out", "inOut", "spring", "hold"] as const;
export type Ease = (typeof EASES)[number];
/** `at` is seconds since the scene appeared. `ease` is how it travels to the next key. */
export type Key = {
  at: number;
  value: number;
  ease: Ease;
  /** A moment in the original clip, such as the start of a word. The key follows it through cuts, and uses `at` if it was cut out. */
  pin?: number;
};
/** A fixed number, or one that changes over time. Keys are sorted by time. */
export type Animated = number | Key[];

/** How far along a move is, from 0 to 1. Spring goes slightly past 1 and settles. */
export function eased(ease: Ease, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  switch (ease) {
    case "linear": return t;
    case "in": return t ** 3;
    case "out": return 1 - (1 - t) ** 3;
    case "inOut": return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    case "spring": return 1 - Math.exp(-7 * t) * Math.cos(9 * t);
    case "hold": return 0;
  }
}

export function valueAt(animated: Animated, seconds: number): number {
  if (typeof animated === "number") return animated;
  const next = animated.findIndex((k) => k.at > seconds);
  if (next === 0) return animated[0]!.value;
  const from = animated[next < 0 ? animated.length - 1 : next - 1];
  if (!from) return 0;
  const to = next < 0 ? undefined : animated[next]!;
  return to ? from.value + (to.value - from.value) * eased(from.ease, (seconds - from.at) / (to.at - from.at)) : from.value;
}

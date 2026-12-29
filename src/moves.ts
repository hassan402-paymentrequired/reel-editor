// Ready-made ways for a layer to arrive and leave. They write ordinary keys, which can then be changed.
import type { Animated, Ease } from "./animate.ts";
import type { Layer } from "./scene.ts";

export const MOVES = ["fade", "pop", "slide-up", "slide-down", "slide-left", "slide-right", "draw", "type"] as const;
export type Move = (typeof MOVES)[number];

const SLIDE = 12;
const lengths: Record<Move, number> = { fade: 0.3, pop: 0.55, "slide-up": 0.45, "slide-down": 0.45, "slide-left": 0.45, "slide-right": 0.45, draw: 0.7, type: 0.7 };

export function addMove(layer: Layer, move: Move, way: "enter" | "exit"): Layer {
  if (way === "exit" && layer.to === null) throw new Error(`Layer "${layer.name}" needs an end time (to) before it can have an exit.`);
  const long = lengths[move] * (way === "enter" ? 1 : 0.6);
  const start = way === "enter" ? layer.from : layer.to! - long;
  /** Travel between `away` and where the layer rests. A property that already has other keys keeps them. */
  const travel = (rest: Animated, away: number, ease: Ease, length = long): Animated => {
    const keys = typeof rest === "number" ? [] : rest;
    const settled = typeof rest === "number" ? rest : way === "enter" ? rest[0]!.value : rest[rest.length - 1]!.value;
    const [a, b] = way === "enter" ? [away, settled] : [settled, away];
    const pair = [{ at: start, value: a, ease: way === "enter" ? ease : ("in" as const) }, { at: start + length, value: b, ease: "linear" as const }];
    const clear = way === "enter" ? keys.every((k) => k.at >= start + length) : keys.every((k) => k.at <= start);
    if (!clear) return rest;
    return way === "enter" ? [...pair, ...keys] : [...keys, ...pair];
  };
  const { shape } = layer;
  const shown = { ...layer, opacity: travel(layer.opacity, 0, "out", Math.min(long, 0.2)) };
  const rest = (a: Animated) => (typeof a === "number" ? a : way === "enter" ? a[0]!.value : a[a.length - 1]!.value);
  switch (move) {
    case "fade": return { ...layer, opacity: travel(layer.opacity, 0, "out") };
    case "pop": return { ...shown, scale: travel(layer.scale, rest(layer.scale) * 0.4, "spring") };
    case "slide-up": return { ...shown, y: travel(layer.y, rest(layer.y) + (way === "enter" ? SLIDE : -SLIDE), "out") };
    case "slide-down": return { ...shown, y: travel(layer.y, rest(layer.y) + (way === "enter" ? -SLIDE : SLIDE), "out") };
    case "slide-left": return { ...shown, x: travel(layer.x, rest(layer.x) + (way === "enter" ? SLIDE : -SLIDE), "out") };
    case "slide-right": return { ...shown, x: travel(layer.x, rest(layer.x) + (way === "enter" ? -SLIDE : SLIDE), "out") };
    case "draw":
      if (shape.type !== "path") throw new Error(`"draw" only works on a path, and "${layer.name}" is a ${shape.type}.`);
      return { ...layer, shape: { ...shape, draw: travel(shape.draw, 0, "inOut") } };
    case "type":
      if (shape.type !== "text") throw new Error(`"type" only works on text, and "${layer.name}" is a ${shape.type}.`);
      return { ...layer, shape: { ...shape, reveal: travel(shape.reveal, 0, "linear") } };
  }
}

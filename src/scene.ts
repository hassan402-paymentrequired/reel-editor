// A scene is a drawing made of layers that move. Layers are data, so what Claude makes can be changed by hand.
import type { Animated, Key } from "./animate.ts";
import { segments, type Plan } from "./plan.ts";

export const ICONS = [
  "arrow-right", "bell", "bot", "brain", "bug", "calendar", "camera", "chart", "check", "clock", "cloud", "code", "coins", "cpu", "credit-card",
  "database", "download", "eye", "file", "flame", "folder", "git-branch", "globe", "heart", "home", "key", "laptop", "layers", "lightbulb", "link",
  "lock", "mail", "map-pin", "message", "mic", "music", "package", "pencil", "phone", "play", "rocket", "search", "send", "server", "settings",
  "shield", "shopping-cart", "smile", "star", "target", "terminal", "thumbs-up", "trending-up", "trophy", "upload", "user", "users", "video",
  "wallet", "warning", "wifi", "x", "zap",
] as const;
export type IconName = (typeof ICONS)[number];

/** A colour from the project's look, so changing the look recolours every scene, or a fixed one. */
export type Paint = "background" | "ink" | "accent" | `#${string}`;
type Outline = { stroke: Paint | null; strokeWidth: number };

/** Sizes are for a frame 1080 wide and grow or shrink with it. */
export type Shape =
  | { type: "text"; text: string; size: number; weight: 500 | 800; font: "wide" | "plain"; stretch: Animated; reveal: Animated; align: "left" | "center" | "right"; color: Paint }
  | ({ type: "box"; width: number; height: number; radius: number; fill: Paint | null } & Outline)
  | ({ type: "ellipse"; width: number; height: number; fill: Paint | null } & Outline)
  | ({ type: "path"; d: string; viewBox: [number, number]; width: number; fill: Paint | null; draw: Animated } & Outline)
  | { type: "icon"; name: IconName; size: number; color: Paint; strokeWidth: number }
  | { type: "image"; file: string; width: number; radius: number };

export type Layer = {
  id: string;
  name: string;
  hidden: boolean;
  locked: boolean;
  /** Seconds since the scene appeared. No end means until the scene leaves. */
  from: number;
  to: number | null;
  /** A moment in the original clip this layer arrives on. The layer and its keys move with it. */
  pin: number | null;
  /** The layer's centre, as a percentage of the scene's area. */
  x: Animated;
  y: Animated;
  scale: Animated;
  rotation: Animated;
  opacity: Animated;
  shape: Shape;
};

export const layerDefaults = { hidden: false, locked: false, from: 0, to: null, pin: null, x: 50, y: 50, scale: 1, rotation: 0, opacity: 1 };

const mapShape = (shape: Shape, fn: (a: Animated) => Animated): Shape => {
  if (shape.type === "text") return { ...shape, stretch: fn(shape.stretch), reveal: fn(shape.reveal) };
  return shape.type === "path" ? { ...shape, draw: fn(shape.draw) } : shape;
};

/** Work out when pinned layers and keys happen in this edit. `from` and `to` are the scene's frames in the edited video. */
export function resolveLayers(layers: Layer[], plan: Pick<Plan, "clips" | "fps" | "source">, from: number, to: number): Layer[] {
  const all = segments(plan);
  const when = (pin: number): number | undefined => {
    const frame = Math.round(pin * plan.fps);
    for (const s of all) {
      const at = s.outFrom + frame - s.sourceFrom;
      if (frame >= s.sourceFrom && frame < s.sourceFrom + s.frames && at >= from && at < to) return (at - from) / plan.fps;
    }
    return undefined;
  };
  return layers.map((layer) => {
    const shift = layer.pin === null ? 0 : (when(layer.pin) ?? layer.from) - layer.from;
    const time = (k: Key): Key => ({ ...k, at: (k.pin === undefined ? undefined : when(k.pin)) ?? k.at + shift });
    const move = (a: Animated): Animated => (typeof a === "number" ? a : a.map(time).sort((p, q) => p.at - q.at));
    return {
      ...layer, from: layer.from + shift, to: layer.to === null ? null : layer.to + shift,
      x: move(layer.x), y: move(layer.y), scale: move(layer.scale), rotation: move(layer.rotation), opacity: move(layer.opacity), shape: mapShape(layer.shape, move),
    };
  });
}

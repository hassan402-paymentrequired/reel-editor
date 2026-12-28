import { interpolate, spring } from "remotion";
import type { TimedVisual } from "../src/plan.ts";

export type Box = { x: number; y: number; width: number; height: number; radius: number };

/** Where the speaker sits, and the space left for a visual, when they share the frame. */
export function sharedLayout(width: number, height: number): { speaker: Box; visual: Box; unit: number } {
  const unit = Math.min(width, height) / 1080;
  const m = 44 * unit;
  if (width > height) {
    const w = width * 0.4;
    return {
      unit,
      speaker: { x: width - w - m, y: m, width: w, height: height - m * 2, radius: 44 * unit },
      visual: { x: m * 2, y: m, width: width - w - m * 5, height: height - m * 2, radius: 0 },
    };
  }
  const h = height * 0.46;
  return {
    unit,
    speaker: { x: m, y: height - h - m, width: width - m * 2, height: h, radius: 52 * unit },
    visual: { x: m * 1.5, y: m * 1.5, width: width - m * 3, height: height - h - m * 3.5, radius: 0 },
  };
}

export const MOVE = 16;

/** 0 while the speaker fills the frame, 1 while they are in their card. Stays put between two visuals that follow closely. */
export function sharing(frame: number, fps: number, visuals: TimedVisual[]): number {
  const spans: { from: number; to: number }[] = [];
  for (const v of visuals) {
    if (v.visual.placement !== "share") continue;
    const last = spans[spans.length - 1];
    if (last && v.from - last.to < fps * 0.8) last.to = Math.max(last.to, v.to);
    else spans.push({ from: v.from, to: v.to });
  }
  return Math.max(0, ...spans.map((s) => {
    if (frame < s.from || frame > s.to) return 0;
    const config = { damping: 200 };
    return spring({ frame: frame - s.from, fps, durationInFrames: MOVE, config }) - spring({ frame: frame - (s.to - MOVE), fps, durationInFrames: MOVE, config });
  }));
}

export const mix = (from: Box, to: Box, p: number): Box => ({
  x: interpolate(p, [0, 1], [from.x, to.x]),
  y: interpolate(p, [0, 1], [from.y, to.y]),
  width: interpolate(p, [0, 1], [from.width, to.width]),
  height: interpolate(p, [0, 1], [from.height, to.height]),
  radius: interpolate(p, [0, 1], [from.radius, to.radius]),
});

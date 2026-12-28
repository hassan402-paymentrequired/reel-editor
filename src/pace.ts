import type { Word } from "./plan.ts";

/** Anybody, the editor's typeface, can be drawn at any width from 50 (narrow) to 150 (wide). */
export const NARROWEST = 50;
export const WIDEST = 150;

/** How wide to draw each word so that it shows how long it took to say, compared with this speaker's usual pace. */
export function wordWidths(words: Word[]): number[] {
  const pace = (w: Word) => (w.end - w.start) / Math.max(2, w.text.length);
  const sorted = words.map(pace).sort((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)] || 0.07;
  return words.map((w) => Math.round(Math.max(NARROWEST, Math.min(WIDEST, 100 * (pace(w) / usual) ** 0.8))));
}

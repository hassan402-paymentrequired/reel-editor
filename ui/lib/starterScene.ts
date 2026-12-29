import type { VisualContent } from "@engine/plan";
import { addMove } from "@engine/moves";
import { layerDefaults, type Layer } from "@engine/scene";

/** A first scene to change: the words popping in over a line that draws itself. */
export function starterScene(said: string): VisualContent {
  const words: Layer = { ...layerDefaults, id: "words", name: "Words", y: 46, shape: { type: "text", text: said, size: 110, weight: 800, font: "wide", stretch: 100, reveal: 1, align: "center", color: "ink" } };
  const underline: Layer = {
    ...layerDefaults, id: "underline", name: "Underline", from: 0.25, y: 74,
    shape: { type: "path", d: "M4 16 C 60 4 140 4 196 12", viewBox: [200, 20], width: 560, fill: null, stroke: "accent", strokeWidth: 14, draw: 1 },
  };
  return { type: "scene", title: said.slice(0, 80) || "Scene", layers: [addMove(underline, "draw", "enter"), addMove(words, "pop", "enter")] };
}

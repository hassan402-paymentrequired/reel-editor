import { valueAt } from "../../src/animate.ts";
import { TEXT, WIDE } from "../useFont.ts";
import type { ShapeProps } from "./LayerView.tsx";

export const TextLayer = ({ shape: s, now, unit, paint, over }: ShapeProps<"text">) => {
  const letters = Array.from(s.text);
  const shown = Math.round(letters.length * Math.min(1, Math.max(0, valueAt(s.reveal, now))));
  return (
    <div
      style={{
        fontFamily: s.font === "wide" ? WIDE : TEXT, fontWeight: s.weight, fontSize: s.size * unit, fontStretch: s.font === "wide" ? `${valueAt(s.stretch, now)}%` : undefined,
        lineHeight: 1.08, letterSpacing: "-0.025em", textAlign: s.align, color: paint(s.color), whiteSpace: "pre-wrap", textShadow: over ? "0 4px 30px rgba(0,0,0,0.65)" : undefined,
      }}
    >
      {letters.slice(0, shown).join("")}
      {/* The rest keeps its space, so lines don't jump about while typing. */}
      {shown < letters.length && <span style={{ visibility: "hidden" }}>{letters.slice(shown).join("")}</span>}
    </div>
  );
};

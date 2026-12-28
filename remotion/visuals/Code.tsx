import { interpolate, useCurrentFrame } from "remotion";
import { TEXT } from "../useFont.ts";
import type { VisualProps } from "./VisualCard.tsx";

type Content = { title: string; code: string; highlightLines: number[] };

/** Code types itself in line by line, then everything but the marked lines dims. */
export const Code = ({ content, look, unit }: VisualProps<Content>) => {
  const frame = useCurrentFrame();
  const lines = content.code.replace(/\t/g, "  ").split("\n");
  const longest = Math.max(12, ...lines.map((l) => l.length));
  const size = Math.max(18, Math.min(42, 1420 / longest, 720 / lines.length));
  const focus = interpolate(frame, [lines.length * 2 + 10, lines.length * 2 + 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ background: "#131A19", border: `${2 * unit}px solid rgba(255,255,255,0.12)`, borderRadius: 32 * unit, overflow: "hidden", color: "#E9F0ED", boxShadow: `0 ${40 * unit}px ${90 * unit}px rgba(0,0,0,0.45)` }}>
      {content.title && <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 28 * unit, padding: `${22 * unit}px ${36 * unit}px`, borderBottom: `${2 * unit}px solid rgba(255,255,255,0.1)`, color: "#9FB0AB" }}>{content.title}</div>}
      <div style={{ padding: `${30 * unit}px 0`, fontFamily: "'SF Mono', Menlo, 'DejaVu Sans Mono', monospace", fontSize: size * unit, lineHeight: 1.6, whiteSpace: "pre" }}>
        {lines.map((line, i) => {
          const marked = content.highlightLines.includes(i + 1);
          const shown = interpolate(frame, [i * 2 + 4, i * 2 + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const dim = content.highlightLines.length && !marked ? 1 - focus * 0.62 : 1;
          return (
            <div key={i} style={{ opacity: shown * dim, transform: `translateX(${(1 - shown) * -16 * unit}px)`, padding: `0 ${36 * unit}px`, boxShadow: marked ? `inset ${8 * unit * focus}px 0 0 ${look.accent}` : undefined, background: marked ? `rgba(255,255,255,${0.08 * focus})` : undefined }}>
              {line || " "}
            </div>
          );
        })}
      </div>
    </div>
  );
};

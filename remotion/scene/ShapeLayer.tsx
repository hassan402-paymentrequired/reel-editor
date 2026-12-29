import { valueAt } from "../../src/animate.ts";
import type { ShapeProps } from "./LayerView.tsx";

export const BoxLayer = ({ shape: s, unit, paint }: ShapeProps<"box"> | ShapeProps<"ellipse">) => (
  <div
    style={{
      boxSizing: "border-box", width: s.width * unit, height: s.height * unit, borderRadius: s.type === "ellipse" ? "50%" : s.radius * unit,
      backgroundColor: s.fill ? paint(s.fill) : undefined, border: s.stroke ? `${s.strokeWidth * unit}px solid ${paint(s.stroke)}` : undefined,
    }}
  />
);

export const PathLayer = ({ shape: s, now, unit, paint }: ShapeProps<"path">) => {
  const draw = Math.min(1, Math.max(0, valueAt(s.draw, now)));
  const [w, h] = s.viewBox;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={s.width * unit} height={(s.width * unit * h) / w} style={{ display: "block", overflow: "visible" }}>
      {/* A round line cap would show as a dot before the line starts. */}
      {draw > 0 && (
        <path
          d={s.d} pathLength={1} fill={s.fill ? paint(s.fill) : "none"} stroke={s.stroke ? paint(s.stroke) : "none"} strokeWidth={(s.strokeWidth * w) / s.width}
          strokeLinecap="round" strokeLinejoin="round" strokeDasharray={draw < 1 ? "1 1" : undefined} strokeDashoffset={draw < 1 ? 1 - draw : undefined}
        />
      )}
    </svg>
  );
};

import { Easing, interpolate, useCurrentFrame } from "remotion";
import { WIDE, TEXT } from "../useFont.ts";
import type { VisualProps } from "./VisualCard.tsx";

/** Counts up to the first number in the value, keeping whatever surrounds it: "₦10,000", "43%", "3.5x". */
function countTo(value: string, p: number): string {
  const found = /\d[\d,]*(\.\d+)?/.exec(value);
  if (!found) return value;
  const target = Number(found[0].replace(/,/g, ""));
  const decimals = found[1] ? found[1].length - 1 : 0;
  const now = (target * p).toFixed(decimals);
  const shown = found[0].includes(",") ? Number(now).toLocaleString("en", { minimumFractionDigits: decimals }) : now;
  return value.slice(0, found.index) + shown + value.slice(found.index + found[0].length);
}

export const NumberCount = ({ content, look, unit, frames, over }: VisualProps<{ value: string; label: string }>) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [2, Math.min(34, frames * 0.6)], [0, 1], { easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = Math.min(300, 1500 / Math.max(3, content.value.length));
  const shadow = over ? "0 4px 30px rgba(0,0,0,0.65)" : undefined;
  return (
    <div style={{ color: look.ink, textShadow: shadow }}>
      <div style={{ fontFamily: WIDE, fontWeight: 800, fontStretch: `${60 + p * 50}%`, fontSize: size * unit, lineHeight: 0.95, letterSpacing: "-0.04em", color: look.accent, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {countTo(content.value, p)}
      </div>
      <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 50 * unit, lineHeight: 1.25, marginTop: 28 * unit }}>{content.label}</div>
    </div>
  );
};

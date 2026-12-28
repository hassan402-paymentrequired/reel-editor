import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { TEXT, WIDE } from "../useFont.ts";
import type { VisualProps } from "./VisualCard.tsx";

/** Points arrive evenly across the time the list is on screen. */
export const ListPoints = ({ content, look, unit, frames, over }: VisualProps<{ title: string; items: string[] }>) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const every = Math.min(fps * 1.2, (frames * 0.7) / Math.max(1, content.items.length));
  const size = content.items.length > 4 ? 48 : 58;
  return (
    <div style={{ color: look.ink, textShadow: over ? "0 4px 30px rgba(0,0,0,0.65)" : undefined }}>
      {content.title && <div style={{ fontFamily: WIDE, fontWeight: 800, fontStretch: "112%", fontSize: 72 * unit, lineHeight: 1.05, letterSpacing: "-0.03em", marginBottom: 36 * unit }}>{content.title}</div>}
      {content.items.map((item, i) => {
        const p = spring({ frame: frame - 6 - i * every, fps, durationInFrames: 14, config: { damping: 200 } });
        return (
          <div key={i} style={{ display: "flex", gap: 26 * unit, alignItems: "baseline", fontFamily: TEXT, fontWeight: 500, fontSize: size * unit, lineHeight: 1.25, marginTop: 20 * unit, opacity: p, transform: `translateX(${(1 - p) * -40 * unit}px)` }}>
            <span style={{ flex: "none", width: 34 * unit * p, height: 14 * unit, borderRadius: 7 * unit, background: look.accent, alignSelf: "center" }} />
            <span>{item}</span>
          </div>
        );
      })}
    </div>
  );
};

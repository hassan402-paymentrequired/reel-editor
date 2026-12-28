import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { WIDE } from "../useFont.ts";
import type { VisualProps } from "./VisualCard.tsx";

/** Words land one after another, each opening out from narrow to wide. */
export const Headline = ({ content, look, unit, over }: VisualProps<{ text: string }>) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = content.text.split(/\s+/).filter(Boolean);
  const size = content.text.length > 60 ? 74 : content.text.length > 28 ? 98 : 132;
  return (
    <div style={{ fontFamily: WIDE, fontWeight: 800, fontSize: size * unit, lineHeight: 1.02, letterSpacing: "-0.03em", color: look.ink, textShadow: over ? "0 4px 30px rgba(0,0,0,0.65)" : undefined }}>
      {words.map((w, i) => {
        const p = spring({ frame: frame - i * 3, fps, durationInFrames: 14, config: { damping: 200 } });
        return <span key={i} style={{ fontStretch: `${50 + p * 62}%`, opacity: p, color: i === words.length - 1 ? look.accent : undefined }}>{w} </span>;
      })}
    </div>
  );
};

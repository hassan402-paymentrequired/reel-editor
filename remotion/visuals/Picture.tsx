import { Img, interpolate, useCurrentFrame } from "remotion";
import { TEXT } from "../useFont.ts";
import type { VisualProps } from "./VisualCard.tsx";

/** A framed picture that drifts in slowly so it never sits still. */
export const Picture = ({ content, src, look, unit, frames, height }: VisualProps<{ caption: string }> & { src: string }) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, frames], [1, 1.06]);
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ display: "inline-block", overflow: "hidden", borderRadius: 32 * unit, boxShadow: `0 ${40 * unit}px ${90 * unit}px rgba(0,0,0,0.45)`, lineHeight: 0 }}>
        <Img src={src} style={{ maxWidth: "100%", maxHeight: height - (content.caption ? 110 * unit : 0), transform: `scale(${scale})` }} />
      </div>
      {content.caption && <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 40 * unit, color: look.ink, marginTop: 26 * unit, textShadow: "0 2px 16px rgba(0,0,0,0.6)" }}>{content.caption}</div>}
    </div>
  );
};

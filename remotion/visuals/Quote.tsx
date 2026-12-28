import { interpolate, useCurrentFrame } from "remotion";
import { TEXT } from "../useFont.ts";
import type { VisualProps } from "./VisualCard.tsx";

type Content = { author: string; source: string; text: string; highlight: string };

/** A comment or passage, with a marker drawn across the words that matter. */
export const Quote = ({ content, look, unit, frames }: VisualProps<Content>) => {
  const frame = useCurrentFrame();
  const at = content.highlight ? content.text.toLowerCase().indexOf(content.highlight.toLowerCase()) : -1;
  const sweep = interpolate(frame, [14, Math.min(44, frames * 0.7)], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = content.text.length > 260 ? 34 : content.text.length > 130 ? 42 : 52;
  return (
    <div style={{ background: "#FFFFFF", color: "#17211F", borderRadius: 36 * unit, padding: 48 * unit, fontFamily: TEXT, fontWeight: 500, boxShadow: `0 ${40 * unit}px ${90 * unit}px rgba(0,0,0,0.4)` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 * unit, marginBottom: 30 * unit }}>
        <div style={{ width: 72 * unit, height: 72 * unit, borderRadius: "50%", background: "#17211F", color: "#FFFFFF", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 34 * unit }}>
          {(content.author.replace(/^@/, "")[0] ?? "?").toUpperCase()}
        </div>
        <div style={{ lineHeight: 1.25 }}>
          <div style={{ fontWeight: 800, fontSize: 34 * unit }}>{content.author}</div>
          <div style={{ fontSize: 28 * unit, color: "#5E6B68" }}>{content.source}</div>
        </div>
      </div>
      <div style={{ fontSize: size * unit, lineHeight: 1.42, whiteSpace: "pre-wrap" }}>
        {at < 0 ? content.text : (
          <>
            {content.text.slice(0, at)}
            <span style={{ backgroundImage: `linear-gradient(${look.accent}, ${look.accent})`, backgroundRepeat: "no-repeat", backgroundSize: `${sweep}% 100%`, borderRadius: 6 * unit, padding: `${2 * unit}px 0` }}>
              {content.text.slice(at, at + content.highlight.length)}
            </span>
            {content.text.slice(at + content.highlight.length)}
          </>
        )}
      </div>
    </div>
  );
};

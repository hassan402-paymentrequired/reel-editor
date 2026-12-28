import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionPage, CaptionStyle } from "../src/plan.ts";
import type { Box } from "./layout.ts";
import { TEXT, useFont, WIDE } from "./useFont.ts";

type Props = { page: CaptionPage; style: CaptionStyle; widths?: number[]; speaker: Box; sharing: number };

export const Caption = ({ page, style, widths, speaker, sharing }: Props) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  useFont(page.words.map((w) => w.text).join(" "));

  const pop = spring({ frame, fps, durationInFrames: 6, config: { damping: 200 } });
  const now = frame + page.from;
  const unit = Math.min(width, height) / 1080;
  // In the speaker's card there's less room, so captions get smaller and move to its lower edge.
  const place = style.positionPercent + (84 - style.positionPercent) * sharing;
  const size = style.fontSize * unit * (1 - 0.22 * sharing);

  return (
    <div
      style={{
        position: "absolute",
        left: speaker.x + speaker.width * 0.06,
        width: speaker.width * 0.88,
        top: speaker.y + (speaker.height * place) / 100,
        transform: `translateY(-50%) scale(${0.88 + pop * 0.12})`,
        textAlign: "center",
        fontFamily: widths ? WIDE : TEXT,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.15,
        letterSpacing: "-0.02em",
        overflowWrap: "break-word",
        textTransform: style.uppercase ? "uppercase" : "none",
        textShadow: "0 2px 6px rgba(0,0,0,0.75), 0 6px 28px rgba(0,0,0,0.6)",
      }}
    >
      {page.words.map((w, i) => {
        const next = page.words[i + 1];
        const active = now >= w.from && (!next || now < next.from);
        return (
          <span key={`${w.index}-${i}`} style={{ color: active ? style.highlightColor : style.color, fontStretch: widths ? `${widths[w.index] ?? 100}%` : undefined }}>
            {w.text}{next ? " " : ""}
          </span>
        );
      })}
    </div>
  );
};

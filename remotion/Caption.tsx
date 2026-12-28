import "@fontsource/inter/800.css";
import { useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionPage, CaptionStyle } from "../src/plan.ts";

export const Caption = ({ page, style }: { page: CaptionPage; style: CaptionStyle }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const text = page.words.map((w) => w.text).join(" ");

  // Don't draw a frame until the font has every letter in this caption, Yoruba ones included.
  const [handle] = useState(() => delayRender("Loading caption font"));
  useEffect(() => {
    document.fonts.load("800 80px Inter", text).then(() => continueRender(handle), cancelRender);
  }, [handle, text]);

  const pop = spring({ frame, fps, durationInFrames: 6, config: { damping: 200 } });
  const now = frame + page.from;
  // Sizes are set for a 1080-wide frame.
  const unit = Math.min(1, width / 1080);

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          top: `${style.positionPercent}%`,
          left: "7%",
          right: "7%",
          transform: `translateY(-50%) scale(${0.88 + pop * 0.12})`,
          textAlign: "center",
          fontFamily: "Inter, sans-serif",
          fontWeight: 800,
          fontSize: style.fontSize * unit,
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
            <span key={w.from + "-" + i} style={{ color: active ? style.highlightColor : style.color }}>
              {w.text}
              {next ? " " : ""}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

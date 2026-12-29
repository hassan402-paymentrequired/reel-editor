import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { Look, Visual, VisualContent } from "../../src/plan.ts";
import { MOVE, type Box } from "../layout.ts";
import { useFont } from "../useFont.ts";
import { Code } from "./Code.tsx";
import { Headline } from "./Headline.tsx";
import { ListPoints } from "./ListPoints.tsx";
import { NumberCount } from "./NumberCount.tsx";
import { Picture } from "./Picture.tsx";
import { Quote } from "./Quote.tsx";

export type VisualProps<T> = { content: T; look: Look; unit: number; frames: number; height: number; over: boolean };
type Props = { visual: Visual; content: Exclude<VisualContent, { type: "scene" }>; frames: number; look: Look; mediaUrl: string; area: Box; unit: number };

export const VisualCard = ({ visual, content: c, frames, look, mediaUrl, area, unit }: Props) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  useFont(JSON.stringify(c));

  // Tips up into place like a card stood on a table, then tips away.
  const enter = spring({ frame, fps, durationInFrames: 18, config: { damping: 16, mass: 0.7 } });
  const over = visual.placement === "over";
  // Be gone before the speaker grows back into this space.
  const gone = visual.placement !== "share" ? frames : frames - MOVE + 5;
  const leave = interpolate(frame, [gone - 8, gone], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // Floating visuals stay in the top third, clear of the face and captions.
  const full = visual.placement === "full";
  const box = full ? { x: width * 0.08, y: height * 0.06, width: width * 0.84, height: height * 0.88 } : over ? { x: width * 0.07, y: height * 0.07, width: width * 0.86, height: height * 0.3 } : area;
  const shared = { look, unit, frames, height: box.height, over };

  let body: ReactNode;
  if (c.type === "headline") body = <Headline content={c} {...shared} />;
  else if (c.type === "number") body = <NumberCount content={c} {...shared} />;
  else if (c.type === "quote") body = <Quote content={c} {...shared} />;
  else if (c.type === "code") body = <Code content={c} {...shared} />;
  else if (c.type === "list") body = <ListPoints content={c} {...shared} />;
  else body = <Picture content={c} src={`${mediaUrl}/files/${c.file}`} {...shared} />;

  return (
    <AbsoluteFill style={full ? { backgroundColor: look.background, opacity: Math.min(1, frame / 5) * (1 - leave) } : undefined}>
      <div style={{ position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height, display: "flex", alignItems: "center", justifyContent: "center", perspective: 1800 * unit }}>
        <div
          style={{
            width: "100%",
            transformOrigin: "50% 100%",
            transform: `translateY(${(1 - enter) * 70 * unit - leave * 30 * unit}px) rotateX(${(1 - enter) * -38 + leave * 16}deg) scale(${0.94 + enter * 0.06})`,
            opacity: Math.min(1, frame / 4) * (1 - leave),
          }}
        >
          {body}
        </div>
      </div>
    </AbsoluteFill>
  );
};

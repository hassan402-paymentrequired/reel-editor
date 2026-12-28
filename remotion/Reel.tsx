import { AbsoluteFill, OffthreadVideo, Sequence } from "remotion";
import { captionPages, segments } from "../src/plan.ts";
import { Caption } from "./Caption.tsx";
import type { ReelProps } from "./Root.tsx";

export const Reel = ({ plan, clipUrl }: ReelProps) => (
  <AbsoluteFill style={{ backgroundColor: "#0D1117" }}>
    {clipUrl &&
      segments(plan).map((s) => (
        <Sequence key={s.clip} from={s.outFrom} durationInFrames={s.frames} premountFor={plan.fps}>
          <OffthreadVideo
            src={clipUrl}
            trimBefore={s.sourceFrom}
            trimAfter={s.sourceFrom + s.frames}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </Sequence>
      ))}
    {plan.captions.enabled &&
      captionPages(plan).map((page) => (
        <Sequence key={page.from} from={page.from} durationInFrames={page.to - page.from}>
          <Caption page={page} style={plan.captions} />
        </Sequence>
      ))}
  </AbsoluteFill>
);

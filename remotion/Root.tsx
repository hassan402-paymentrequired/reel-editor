import { Composition } from "remotion";
import { defaultCaptions, defaultLook, outputFrames, type Plan } from "../src/plan.ts";
import { Reel } from "./Reel.tsx";

export type ReelProps = { plan: Plan; mediaUrl: string };

const empty: Plan = {
  id: "empty", name: "Empty", createdAt: "", fps: 30, width: 1080, height: 1920,
  source: { file: "", original: "", duration: 1, width: 1080, height: 1920 },
  version: 0, clips: [{ start: 0, end: 1 }], words: [], captions: defaultCaptions, visuals: [], look: defaultLook, music: null,
};

export const Root = () => (
  <Composition
    id="Reel"
    component={Reel}
    defaultProps={{ plan: empty, mediaUrl: "" }}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={30}
    calculateMetadata={({ props }) => ({
      fps: props.plan.fps,
      width: props.plan.width,
      height: props.plan.height,
      durationInFrames: Math.max(1, outputFrames(props.plan)),
    })}
  />
);

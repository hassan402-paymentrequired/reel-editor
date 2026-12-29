import { AbsoluteFill, Audio, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { captionPages, outputFrames, segments, visualsOnTimeline } from "../src/plan.ts";
import { wordWidths } from "../src/pace.ts";
import { Caption } from "./Caption.tsx";
import { mix, sharedLayout, sharing } from "./layout.ts";
import type { ReelProps } from "./Root.tsx";
import { Scene } from "./scene/Scene.tsx";
import { VisualCard } from "./visuals/VisualCard.tsx";

export const Reel = ({ plan, mediaUrl }: ReelProps) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const visuals = visualsOnTimeline(plan);
  const shared = sharedLayout(width, height);
  const p = sharing(frame, fps, visuals);
  const speaker = mix({ x: 0, y: 0, width, height, radius: 0 }, shared.speaker, p);
  const widths = plan.captions.stretch ? wordWidths(plan.words) : undefined;
  const total = outputFrames(plan);

  return (
    <AbsoluteFill style={{ backgroundColor: plan.look.background }}>
      <div style={{ position: "absolute", left: speaker.x, top: speaker.y, width: speaker.width, height: speaker.height, borderRadius: speaker.radius, overflow: "hidden" }}>
        {mediaUrl && segments(plan).map((s) => (
          <Sequence key={s.clip} from={s.outFrom} durationInFrames={s.frames} premountFor={fps}>
            <OffthreadVideo
              src={`${mediaUrl}/source.mp4`}
              trimBefore={s.sourceFrom}
              trimAfter={s.sourceFrom + s.frames}
              // Faces sit in the upper part of a selfie video, so crop and zoom towards there.
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%", transform: `scale(${s.zoom})`, transformOrigin: "50% 35%" }}
            />
          </Sequence>
        ))}
      </div>

      {visuals.map((v) => (
        <Sequence key={v.visual.id} from={v.from} durationInFrames={v.to - v.from} premountFor={fps}>
          {v.visual.content.type === "scene" ? (
            <Scene layers={v.visual.content.layers} item={v} plan={plan} look={plan.look} mediaUrl={mediaUrl} area={shared.visual} unit={shared.unit} />
          ) : <VisualCard visual={v.visual} content={v.visual.content} frames={v.to - v.from} look={plan.look} mediaUrl={mediaUrl} area={shared.visual} unit={shared.unit} />}
          {mediaUrl && v.visual.sound !== "none" && <Audio src={`${mediaUrl}/sounds/${v.visual.sound}.wav`} volume={0.5} />}
        </Sequence>
      ))}

      {plan.captions.enabled && captionPages(plan).map((page) => (
        <Sequence key={page.from} from={page.from} durationInFrames={page.to - page.from}>
          <Caption page={page} style={plan.captions} widths={widths} speaker={speaker} sharing={p} />
        </Sequence>
      ))}

      {mediaUrl && plan.music && (
        <Audio
          key={plan.music.file}
          loop
          src={`${mediaUrl}/files/${plan.music.file}`}
          loopVolumeCurveBehavior="extend"
          volume={(f) => plan.music!.volume * Math.max(0, Math.min(1, f / (fps * 0.6), (total - f) / (fps * 1.2)))}
        />
      )}
    </AbsoluteFill>
  );
};

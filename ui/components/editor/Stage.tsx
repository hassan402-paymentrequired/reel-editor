import { outputFrames } from "@engine/plan";
import { Player } from "@remotion/player";
import { Reel } from "@video/Reel";
import { useMemo } from "react";
import { useEditorContext } from "@/hooks/useEditor";
import { useFrame, type Playback } from "@/hooks/usePlayback";
import { clock } from "@/lib/utils";

const Timecode = ({ playback, fps, total }: { playback: Playback; fps: number; total: number }) => {
  const now = useFrame(playback, (f) => clock(f / fps));
  return (
    <p className="flex items-baseline justify-center gap-2 font-wide text-lg font-bold tabular-nums">
      {now}<span className="text-sm font-semibold text-muted-foreground">of {clock(total / fps)}</span>
    </p>
  );
};

export const Stage = () => {
  const { plan, playback } = useEditorContext();
  const inputProps = useMemo(() => ({ plan, mediaUrl: `/media/${plan.id}` }), [plan]);
  const total = Math.max(1, outputFrames(plan));
  const wide = plan.width > plan.height;
  return (
    <section aria-label="Video" className="flex min-h-0 flex-col items-center gap-3 pb-9 pr-6 pt-1">
      <div className="overflow-hidden rounded-[22px] shadow-[0_24px_60px_-24px_rgba(23,33,31,0.55)]" style={{ aspectRatio: `${plan.width} / ${plan.height}`, width: `min(${wide ? 44 : 34}vw, calc((100dvh - 372px) * ${plan.width / plan.height}))` }}>
        <Player
          ref={playback.ref}
          component={Reel}
          inputProps={inputProps}
          durationInFrames={total}
          fps={plan.fps}
          compositionWidth={plan.width}
          compositionHeight={plan.height}
          style={{ width: "100%", height: "100%" }}
          clickToPlay
          acknowledgeRemotionLicense
        />
      </div>
      <Timecode playback={playback} fps={plan.fps} total={total} />
    </section>
  );
};

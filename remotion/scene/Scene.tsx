import { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Look, Plan, TimedVisual } from "../../src/plan.ts";
import { resolveLayers, type Layer, type Paint } from "../../src/scene.ts";
import { MOVE, type Box } from "../layout.ts";
import { useFont } from "../useFont.ts";
import { LayerView } from "./LayerView.tsx";

type Props = { layers: Layer[]; item: TimedVisual; plan: Plan; look: Look; mediaUrl: string; area: Box; unit: number };

/** Draws a scene's layers, back to front. Its layers bring their own movement, so it only fades at its ends. */
export const Scene = ({ layers, item, plan, look, mediaUrl, area, unit }: Props) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const resolved = useMemo(() => resolveLayers(layers, plan, item.from, item.to), [layers, plan, item.from, item.to]);
  useFont(layers.map((l) => (l.shape.type === "text" ? l.shape.text : "")).join(" "));

  const { placement } = item.visual;
  const full = placement === "full";
  const box = placement === "share" ? area : { x: 0, y: 0, width, height };
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  // Beside the speaker, be gone before they grow back into this space.
  const end = item.to - item.from - (placement === "share" ? MOVE - 5 : 0);
  const leaving = interpolate(frame, [end - 7, end], [1, 0], clamp);
  const arriving = full ? interpolate(frame, [0, 5], [0, 1], clamp) : 1;
  const paint = (p: Paint) => (p.startsWith("#") ? p : look[p as keyof Look]);

  return (
    <AbsoluteFill style={{ opacity: Math.min(arriving, leaving), backgroundColor: full ? look.background : undefined }}>
      <div style={{ position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height }}>
        {resolved.map((layer) => <LayerView key={layer.id} layer={layer} now={frame / fps} unit={unit} paint={paint} over={placement === "over"} width={box.width} mediaUrl={mediaUrl} />)}
      </div>
    </AbsoluteFill>
  );
};

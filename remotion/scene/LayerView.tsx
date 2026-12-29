import type { ReactNode } from "react";
import { Img } from "remotion";
import { valueAt } from "../../src/animate.ts";
import type { Layer, Paint, Shape } from "../../src/scene.ts";
import { SCENE_ICONS } from "./icons.ts";
import { BoxLayer, PathLayer } from "./ShapeLayer.tsx";
import { TextLayer } from "./TextLayer.tsx";

type Common = { now: number; unit: number; paint: (p: Paint) => string; over: boolean };
export type ShapeProps<T extends Shape["type"]> = Common & { shape: Extract<Shape, { type: T }> };
type Props = Common & { layer: Layer; width: number; mediaUrl: string };

const draw = (shape: Shape, common: Common, mediaUrl: string): ReactNode => {
  switch (shape.type) {
    case "text": return <TextLayer shape={shape} {...common} />;
    case "box":
    case "ellipse": return <BoxLayer shape={shape as Extract<Shape, { type: "box" }>} {...common} />;
    case "path": return <PathLayer shape={shape} {...common} />;
    case "icon": {
      const Icon = SCENE_ICONS[shape.name];
      return <Icon size={shape.size * common.unit} color={common.paint(shape.color)} strokeWidth={shape.strokeWidth} style={{ display: "block" }} />;
    }
    case "image":
      return shape.file && mediaUrl ? <Img src={`${mediaUrl}/files/${shape.file}`} style={{ display: "block", width: shape.width * common.unit, borderRadius: shape.radius * common.unit }} /> : null;
  }
};

/** One layer, placed by its centre. */
export const LayerView = ({ layer: l, width, mediaUrl, ...common }: Props) => {
  const { now } = common;
  if (l.hidden || now < l.from - 1e-6 || (l.to !== null && now >= l.to)) return null;
  return (
    <div style={{ position: "absolute", left: `${valueAt(l.x, now)}%`, top: `${valueAt(l.y, now)}%`, width: 0, height: 0 }}>
      <div
        style={{
          position: "absolute", width: "max-content", maxWidth: width, opacity: Math.min(1, Math.max(0, valueAt(l.opacity, now))),
          transform: `translate(-50%, -50%) rotate(${valueAt(l.rotation, now)}deg) scale(${Math.max(0, valueAt(l.scale, now))})`,
        }}
      >
        {draw(l.shape, common, mediaUrl)}
      </div>
    </div>
  );
};

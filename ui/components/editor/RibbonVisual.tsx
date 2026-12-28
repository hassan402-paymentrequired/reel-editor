import type { TimedVisual } from "@engine/plan";
import type { PointerEvent } from "react";
import { VISUAL_KINDS, visualTitle } from "@/components/editor/visualKinds";
import { cn } from "@/lib/utils";

type Props = { item: TimedVisual; left: number; width: number; on: boolean; onDrag: (e: PointerEvent, part: "whole" | "start" | "end") => void };

export const RibbonVisual = ({ item, left, width, on, onDrag }: Props) => {
  const { content } = item.visual;
  const Icon = VISUAL_KINDS[content.type].icon;
  return (
    <div onPointerDown={(e) => onDrag(e, "whole")} className={cn("absolute top-0.5 flex h-7 cursor-grab items-center gap-1.5 overflow-hidden rounded-lg pl-2.5 pr-3 text-[13px] font-semibold", on ? "bg-show text-background" : "bg-show-soft text-show")} style={{ left, width: Math.max(12, width - 3) }}>
      <Icon className="size-3.5 shrink-0" strokeWidth={2.4} />
      <span className="truncate">{visualTitle(content)}</span>
      <i className="absolute inset-y-0 left-0 w-2 cursor-ew-resize" onPointerDown={(e) => onDrag(e, "start")} />
      <i className="absolute inset-y-0 right-0 w-2 cursor-ew-resize" onPointerDown={(e) => onDrag(e, "end")} />
    </div>
  );
};

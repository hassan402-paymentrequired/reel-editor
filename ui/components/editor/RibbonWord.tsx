import { memo, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

type Props = { text: string; left: number; width: number; stretch: number; on: boolean; onDrag: (e: PointerEvent) => void };

/** A word pulled to fill exactly the time it takes to say. */
export const RibbonWord = memo(({ text, left, width, stretch, on, onDrag }: Props) => {
  const room = width - 6;
  if (room < 5) return null;
  // The typeface covers most of the stretch, and textLength takes up what's left. Tiny gaps get smaller type.
  const size = Math.min(19, Math.max(8, (room / text.length) * 2.4));
  return (
    <svg role="button" aria-label={text} onPointerDown={onDrag} width={width} height={34} className={cn("absolute top-0.5 z-10 cursor-grab overflow-visible rounded-md", on ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-card")} style={{ left }}>
      <text x={3} y={23} textLength={room} lengthAdjust="spacingAndGlyphs" fill="currentColor" className="font-wide" style={{ fontSize: size, fontWeight: 700, fontStretch: `${stretch}%` }}>{text}</text>
    </svg>
  );
});

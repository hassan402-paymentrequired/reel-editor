import type { Clip } from "@engine/plan";
import { useTheme } from "next-themes";
import { memo, useEffect, useRef, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

const PEAKS_PER_SECOND = 50;
const WAVE = 60;

const Wave = memo(({ clip, scale, peaks }: { clip: Clip; scale: number; peaks: number[] }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  const width = Math.min(8000, Math.max(1, Math.round((clip.end - clip.start) * scale)));
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.width = width * 2;
    canvas.height = WAVE * 2;
    ctx.scale(2, 2);
    // Wait a frame so a light or dark switch has reached the page before reading the colour.
    const frame = requestAnimationFrame(() => {
      ctx.fillStyle = getComputedStyle(canvas).color;
      const bar = 4;
      for (let x = 0; x < width; x += bar) {
        const a = Math.floor((clip.start + x / scale) * PEAKS_PER_SECOND);
        const b = Math.max(a + 1, Math.floor((clip.start + (x + bar) / scale) * PEAKS_PER_SECOND));
        let peak = 0;
        for (let i = a; i < b; i++) peak = Math.max(peak, peaks[i] ?? 0);
        const h = Math.max(2, peak ** 0.75 * WAVE);
        ctx.beginPath();
        ctx.roundRect(x + 0.75, (WAVE - h) / 2, 2.5, h, 1.25);
        ctx.fill();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [clip.start, clip.end, scale, peaks, width, resolvedTheme]);
  return <canvas ref={ref} className="pointer-events-none absolute bottom-1.5 left-0 text-[var(--wave)]" style={{ width, height: WAVE }} />;
});

type Props = {
  clip: Clip; left: number; width: number; scale: number; peaks: number[]; on: boolean; lifted?: number; hidden?: number;
  bringBack: () => void; onMove: (e: PointerEvent) => void; onTrim: (e: PointerEvent, side: "start" | "end") => void;
};

export const RibbonClip = ({ clip, left, width, scale, peaks, on, lifted, hidden, bringBack, onMove, onTrim }: Props) => (
  <>
    <div
      onPointerDown={onMove}
      className={cn("group absolute top-0 h-[104px] cursor-grab overflow-hidden rounded-xl bg-background", on && "z-[1] ring-2 ring-foreground", lifted !== undefined && "z-30 cursor-grabbing opacity-90 shadow-xl")}
      style={{ left, width: Math.max(3, width - 3), transform: lifted !== undefined ? `translate(${lifted}px, -6px) rotate(-0.6deg)` : undefined }}
    >
      <Wave clip={clip} scale={scale} peaks={peaks} />
      {(clip.zoom ?? 1) > 1 && width > 60 && <span className="absolute bottom-1.5 right-2.5 rounded-full bg-card px-1.5 text-[11px] font-semibold tabular-nums">{clip.zoom!.toFixed(2)}x</span>}
      {(["start", "end"] as const).map((side) => (
        <i key={side} onPointerDown={(e) => onTrim(e, side)} className={cn("absolute inset-y-0 z-20 flex w-3 max-w-[35%] cursor-ew-resize items-center justify-center opacity-0 transition-opacity group-hover:opacity-100", side === "start" ? "left-0" : "right-0", on && "opacity-100")}>
          <b className="h-9 w-[5px] rounded-full bg-foreground" />
        </i>
      ))}
    </div>
    {hidden && (
      <button type="button" title={`${hidden.toFixed(1)}s cut here. Click to bring it back.`} aria-label={`Bring back ${hidden.toFixed(1)} seconds`} onPointerDown={(e) => e.stopPropagation()} onClick={bringBack} className="absolute -bottom-[7px] z-20 flex h-4 w-4 -translate-x-1/2 items-start justify-center" style={{ left: left + width - 1.5 }}>
        <i className="h-2.5 w-[5px] rounded-full bg-cut transition-transform hover:scale-150" />
      </button>
    )}
  </>
);

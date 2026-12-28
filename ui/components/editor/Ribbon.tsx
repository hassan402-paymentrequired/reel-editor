import { outputFrames, segments, visualsOnTimeline, wordsOnTimeline } from "@engine/plan";
import { wordWidths } from "@engine/pace";
import { Maximize2, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RibbonClip } from "@/components/editor/RibbonClip";
import { RibbonMarker } from "@/components/editor/RibbonMarker";
import { RibbonVisual } from "@/components/editor/RibbonVisual";
import { RibbonWord } from "@/components/editor/RibbonWord";
import { Button } from "@/components/general/Button";
import { Hint } from "@/components/general/Hint";
import { useEditorContext } from "@/hooks/useEditor";
import { useRibbonDrag } from "@/hooks/useRibbonDrag";
import { editorService } from "@/services/editor";

export const PAD = 28;

/** The timeline: your voice as one strip, with each word sitting exactly where you say it. */
export const Ribbon = () => {
  const { plan, selection, select, bringBack } = useEditorContext();
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(80);
  const [peaks, setPeaks] = useState<number[]>([]);
  const seconds = outputFrames(plan) / plan.fps;
  const segs = useMemo(() => segments(plan), [plan]);
  const words = useMemo(() => wordsOnTimeline(plan), [plan]);
  const widths = useMemo(() => wordWidths(plan.words), [plan.words]);
  const visuals = useMemo(() => visualsOnTimeline(plan), [plan]);
  const px = (frames: number) => (frames / plan.fps) * scale;

  const zoom = (by: number) => setScale((s) => Math.max(6, Math.min(420, s * by)));
  const fit = useCallback((shortest = 0) => setScale(Math.max(6, shortest, Math.min(420, ((scroller.current?.clientWidth ?? 900) - PAD * 2) / Math.max(1, seconds)))), [seconds]);
  // Start close enough to read the words, or filled if the video is short.
  useEffect(() => {
    fit(72);
    void editorService.peaks(plan.id).then(setPeaks, () => undefined);
  }, [plan.id]);

  const toFrame = (clientX: number) => {
    const el = scroller.current!;
    return Math.max(0, Math.min(outputFrames(plan) - 1, Math.round(((clientX - el.getBoundingClientRect().left + el.scrollLeft - PAD) / scale) * plan.fps)));
  };
  const drag = useRibbonDrag({ scale, segs, words, toFrame });
  const others = drag.lift ? segs.filter((s) => s.clip !== drag.lift!.index) : [];
  const dropAt = drag.lift && (drag.lift.to < others.length ? others[drag.lift.to].outFrom : outputFrames(plan));
  const step = [0.5, 1, 2, 5, 10, 30, 60, 120].find((s) => s * scale >= 90) ?? 300;

  return (
    <div className="relative rounded-t-[32px] bg-card pt-9">
      <div className="absolute right-5 top-2 z-10 flex">
        <Hint label="Smaller" side="top"><Button variant="ghost" size="icon" className="size-8" aria-label="Zoom out" onClick={() => zoom(1 / 1.4)}><Minus /></Button></Hint>
        <Hint label="Bigger" side="top"><Button variant="ghost" size="icon" className="size-8" aria-label="Zoom in" onClick={() => zoom(1.4)}><Plus /></Button></Hint>
        <Hint label="Fit it all" side="top"><Button variant="ghost" size="icon" className="size-8" aria-label="Fit everything" onClick={() => fit()}><Maximize2 /></Button></Hint>
      </div>
      <div ref={scroller} data-ribbon className="overflow-x-auto overflow-y-hidden" onWheel={(e) => (e.ctrlKey || e.metaKey) && zoom(e.deltaY > 0 ? 0.92 : 1.08)}>
        <div className="relative h-[182px] min-w-full touch-none select-none" style={{ width: seconds * scale + PAD * 2 + 80 }} onPointerDown={(e) => { select(undefined); drag.scrub(e); }}>
          <div className="relative h-6 cursor-ew-resize text-[11px] font-semibold tabular-nums text-muted-foreground">
            {Array.from({ length: Math.floor(seconds / step) + 1 }, (_, i) => i * step).map((t) => (
              <span key={t} className="absolute top-1.5" style={{ left: PAD + t * scale }}>{t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : `${t}s`}</span>
            ))}
          </div>
          <div className="relative h-9">
            {visuals.map((v) => <RibbonVisual key={v.visual.id} item={v} left={PAD + px(v.from)} width={px(v.to - v.from)} on={selection?.type === "visual" && selection.id === v.visual.id} onDrag={(e, part) => drag.moveVisual(e, v, part)} />)}
          </div>
          <div className="relative h-[104px]">
            {segs.map((s, i) => {
              const next = segs[i + 1];
              const hidden = next && plan.clips[i + 1].start - plan.clips[i].end;
              return (
                <RibbonClip
                  key={i}
                  clip={plan.clips[i]}
                  left={PAD + px(s.outFrom) + (drag.gap && i >= drag.gap.index ? drag.gap.seconds * scale : 0)}
                  width={px(s.frames)}
                  scale={scale}
                  peaks={peaks}
                  on={selection?.type === "clip" && selection.index === i}
                  lifted={drag.lift?.index === i ? drag.lift.dx : undefined}
                  hidden={hidden && hidden > 0.04 && !drag.lift && !drag.gap ? hidden : undefined}
                  bringBack={() => bringBack({ start: plan.clips[i].end, end: plan.clips[i + 1].start })}
                  onMove={(e) => drag.moveClip(e, i)}
                  onTrim={(e, side) => drag.trim(e, i, side)}
                />
              );
            })}
            {!drag.lift && !drag.gap && words.map((w, n) => (
              <RibbonWord key={`${w.index}-${w.clip}`} text={w.text} left={PAD + px(w.from)} width={px(w.to - w.from)} stretch={widths[w.index]} on={selection?.type === "words" && selection.words.includes(w.index)} onDrag={(e) => drag.moveWord(e, n)} />
            ))}
            {dropAt !== undefined && <i className="absolute -top-1 z-30 h-[112px] w-1 rounded-full bg-now" style={{ left: PAD + px(dropAt) - 2 }} />}
          </div>
          <RibbonMarker scale={scale} pad={PAD} scroller={scroller} />
        </div>
      </div>
    </div>
  );
};

import { MIN_CLIP, outputFrames, type Segment, type TimedVisual, type TimedWord } from "@engine/plan";
import { useState, type PointerEvent } from "react";
import { useEditorContext } from "@/hooks/useEditor";

/** Follow the pointer until it's let go. */
export function follow(e: PointerEvent, onMove: (dx: number, x: number) => void, onEnd: (moved: boolean) => void) {
  if (e.button !== 0) return;
  e.stopPropagation();
  const target = e.currentTarget as HTMLElement;
  target.setPointerCapture(e.pointerId);
  const from = e.clientX;
  let moved = false;
  const move = (ev: globalThis.PointerEvent) => {
    if (!moved && Math.abs(ev.clientX - from) < 4) return;
    moved = true;
    onMove(ev.clientX - from, ev.clientX);
  };
  const end = () => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", end);
    target.removeEventListener("pointercancel", end);
    onEnd(moved);
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
}

const limit = (n: number, lo: number, hi: number) => Math.max(Math.min(lo, hi), Math.min(hi, n));

type Options = { scale: number; segs: Segment[]; words: TimedWord[]; toFrame: (clientX: number) => number };

/** Everything you can drag on the ribbon. Shows the change as you move, and saves once when you let go. */
export function useRibbonDrag({ scale, segs, words, toFrame }: Options) {
  const { plan, playback, select, save, preview, busy } = useEditorContext();
  const [lift, setLift] = useState<{ index: number; dx: number; to: number }>();
  const [gap, setGap] = useState<{ index: number; seconds: number }>();

  const scrub = (e: PointerEvent) => {
    playback.pause();
    playback.seek(toFrame(e.clientX));
    follow(e, (_, x) => playback.seek(toFrame(x)), () => undefined);
  };

  const trim = (e: PointerEvent, index: number, side: "start" | "end") => {
    const was = plan.clips[index];
    let clips = plan.clips;
    busy.current = true;
    select({ type: "clip", index });
    follow(e, (dx) => {
      const next = { ...was };
      if (side === "start") next.start = limit(was.start + dx / scale, 0, was.end - MIN_CLIP);
      else next.end = limit(was.end + dx / scale, was.start + MIN_CLIP, plan.source.duration);
      clips = plan.clips.map((c, i) => (i === index ? next : c));
      // Hold everything after a dragged left edge still until it's let go.
      if (side === "start") setGap({ index, seconds: next.start - was.start });
      preview({ ...plan, clips });
    }, (moved) => {
      setGap(undefined);
      busy.current = false;
      if (moved) {
        preview(plan);
        save({ clips });
      }
    });
  };

  const moveClip = (e: PointerEvent, index: number) => {
    const { clientX } = e;
    let to = index;
    busy.current = true;
    follow(e, (dx, x) => {
      const at = toFrame(x);
      to = segs.filter((s) => s.clip !== index && s.outFrom + s.frames / 2 < at).length;
      setLift({ index, dx, to });
    }, (moved) => {
      setLift(undefined);
      busy.current = false;
      select({ type: "clip", index: moved ? to : index });
      if (!moved) return playback.seek(toFrame(clientX));
      if (to === index) return;
      const clips = [...plan.clips];
      const [clip] = clips.splice(index, 1);
      clips.splice(to, 0, clip);
      save({ clips });
    });
  };

  /** Nudge when a word shows. Neighbours give way but always keep a few frames. */
  const moveWord = (e: PointerEvent, n: number) => {
    const word = words[n];
    const before = words[n - 1];
    const after = words[n + 1];
    const home = segs[word.clip];
    const lo = Math.max(home.outFrom, before ? before.from + 3 : 0) - word.from;
    const hi = Math.min(home.outFrom + home.frames, after ? after.to - 3 : Infinity) - word.to;
    let next = plan.words;
    busy.current = true;
    follow(e, (dx) => {
      const shift = limit((dx / scale) * plan.fps, Math.min(0, lo), Math.max(0, hi)) / plan.fps;
      const from = plan.words[word.index].start + shift;
      const to = plan.words[word.index].end + shift;
      next = plan.words.map((w, i) => {
        if (i === word.index) return { ...w, start: Math.max(0, from), end: to };
        if (i === before?.index && before.clip === word.clip && w.end > from) return { ...w, end: from };
        if (i === after?.index && after.clip === word.clip && w.start < to) return { ...w, start: to };
        return w;
      });
      preview({ ...plan, words: next });
    }, (moved) => {
      busy.current = false;
      select({ type: "words", words: [word.index] });
      if (!moved) return playback.seek(word.from);
      preview(plan);
      save({ words: next });
    });
  };

  const moveVisual = (e: PointerEvent, { visual, from }: TimedVisual, part: "whole" | "start" | "end") => {
    let next = plan.visuals;
    const { duration } = plan.source;
    busy.current = true;
    follow(e, (dx) => {
      const by = dx / scale;
      const v = { ...visual };
      if (part === "whole") {
        const shift = limit(by, -visual.start, duration - visual.end);
        v.start += shift;
        v.end += shift;
      } else if (part === "start") v.start = limit(visual.start + by, 0, visual.end - 0.5);
      else v.end = limit(visual.end + by, visual.start + 0.5, duration);
      next = plan.visuals.map((x) => (x.id === visual.id ? v : x));
      preview({ ...plan, visuals: next });
    }, (moved) => {
      busy.current = false;
      select({ type: "visual", id: visual.id });
      if (!moved) return playback.seek(Math.min(outputFrames(plan) - 1, from + 20));
      preview(plan);
      save({ visuals: next });
    });
  };

  return { lift, gap, scrub, trim, moveClip, moveWord, moveVisual };
}

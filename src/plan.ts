// The "plan" is the whole edit as JSON. Tools change the plan; Remotion turns it into video.
// Everything is timed against the ORIGINAL clip, so cuts can change without breaking captions.

import type { Layer } from "./scene.ts";

export type Range = { start: number; end: number };
/** A piece of the original that plays. `zoom` is a punch-in: 1 is normal, 1.15 is a little closer. */
export type Clip = Range & { zoom?: number };
export type Word = { text: string; start: number; end: number };
export type CaptionStyle = {
  enabled: boolean;
  wordsPerCaption: number;
  fontSize: number;
  color: string;
  highlightColor: string;
  uppercase: boolean;
  /** 0 = top of the frame, 100 = bottom */
  positionPercent: number;
  /** Stretch each word to match how long it takes to say. */
  stretch: boolean;
};

export const SOUNDS = ["none", "pop", "click", "whoosh", "thud", "chime"] as const;
export type Sound = (typeof SOUNDS)[number];

export type VisualContent =
  | { type: "headline"; text: string }
  | { type: "number"; value: string; label: string }
  | { type: "quote"; author: string; source: string; text: string; highlight: string }
  | { type: "code"; title: string; code: string; highlightLines: number[] }
  | { type: "list"; title: string; items: string[] }
  | { type: "image"; file: string; caption: string }
  | { type: "scene"; title: string; layers: Layer[] };

/** Something shown while certain words are spoken. Times are in the original clip, like words. */
export type Visual = Range & {
  id: string;
  /** "share" moves the speaker into a card and gives this the rest of the frame. "over" floats it on the video. "full" covers the speaker, who is still heard. */
  placement: "share" | "over" | "full";
  sound: Sound;
  content: VisualContent;
};
export type Look = { background: string; ink: string; accent: string };
export type Music = { file: string; name: string; volume: number };
export type Plan = {
  id: string;
  name: string;
  createdAt: string;
  fps: number;
  width: number;
  height: number;
  source: { file: string; original: string; duration: number; width: number; height: number };
  /** Goes up on every change, so the timeline and Claude never overwrite each other. */
  version: number;
  /** The pieces of the original that play, in playing order. */
  clips: Clip[];
  words: Word[];
  captions: CaptionStyle;
  visuals: Visual[];
  look: Look;
  music: Music | null;
};

export const defaultLook: Look = { background: "#0D1117", ink: "#FFFFFF", accent: "#FFC931" };

export const defaultCaptions: CaptionStyle = {
  enabled: true,
  wordsPerCaption: 2,
  fontSize: 84,
  color: "#FFFFFF",
  highlightColor: "#FFC931",
  uppercase: false,
  positionPercent: 68,
  stretch: false,
};

/** Shortest piece worth keeping, in seconds. */
export const MIN_CLIP = 0.1;

/** Remove a stretch of the original from every clip that contains it. */
export function removeRange(clips: Clip[], hole: Range): Clip[] {
  return clips.flatMap((c) => {
    if (hole.end <= c.start || hole.start >= c.end) return [c];
    return [
      { ...c, end: hole.start },
      { ...c, start: hole.end },
    ].filter((part) => part.end - part.start >= MIN_CLIP);
  });
}

/** Bring back a stretch of the original, joining it to the clip it was cut from when possible. */
export function restoreRange(clips: Clip[], range: Range): Clip[] {
  let missing = [range];
  for (const c of clips) missing = missing.flatMap((m) => {
    if (c.end <= m.start || c.start >= m.end) return [m];
    return [{ start: m.start, end: c.start }, { start: c.end, end: m.end }].filter((x) => x.end > x.start);
  });
  const out = clips.map((c) => ({ ...c }));
  const touches = (a: number, b: number) => Math.abs(a - b) < 0.001;
  for (const m of missing) {
    const before = out.find((c) => touches(c.end, m.start));
    const after = out.find((c) => touches(c.start, m.end));
    if (before) before.end = m.end;
    else if (after) after.start = m.start;
    else {
      const at = out.findIndex((c) => c.start > m.start);
      out.splice(at < 0 ? out.length : at, 0, { ...m });
    }
  }
  return out;
}

export type Segment = { clip: number; sourceFrom: number; frames: number; outFrom: number; zoom: number };
type Timing = Pick<Plan, "clips" | "fps" | "source">;

/** Clips in whole frames, back to back, so nothing drifts out of sync. */
export function segments(plan: Timing): Segment[] {
  const total = Math.floor(plan.source.duration * plan.fps);
  let outFrom = 0;
  return plan.clips.map((c, clip) => {
    const sourceFrom = Math.min(total - 1, Math.max(0, Math.round(c.start * plan.fps)));
    const frames = Math.max(1, Math.min(total, Math.round(c.end * plan.fps)) - sourceFrom);
    const segment = { clip, sourceFrom, frames, outFrom, zoom: c.zoom ?? 1 };
    outFrom += frames;
    return segment;
  });
}

export function outputFrames(plan: Timing): number {
  return segments(plan).reduce((n, s) => n + s.frames, 0);
}

export type TimedWord = { index: number; clip: number; text: string; from: number; to: number };
export type CaptionPage = { from: number; to: number; words: TimedWord[] };

/** Put words onto the edited timeline. Words that were cut out disappear; words in a moved clip move with it. */
export function wordsOnTimeline(plan: Timing & Pick<Plan, "words">): TimedWord[] {
  const out: TimedWord[] = [];
  let previous: Segment | undefined;
  for (const seg of segments(plan)) {
    const segEnd = seg.sourceFrom + seg.frames;
    const continues = previous && previous.sourceFrom + previous.frames === seg.sourceFrom;
    plan.words.forEach((w, index) => {
      if (!w.text.trim()) return;
      const a = Math.round(w.start * plan.fps);
      const b = Math.max(a + 1, Math.round(w.end * plan.fps));
      const from = seg.outFrom + Math.max(a, seg.sourceFrom) - seg.sourceFrom;
      const to = seg.outFrom + Math.min(b, segEnd) - seg.sourceFrom;
      if (to <= from) return;
      // A split through the middle of a word shouldn't show it twice.
      const last = out[out.length - 1];
      if (continues && last?.index === index) {
        last.to = to;
        return;
      }
      // Speech recognition lets words run on into the silence after them, so hearing a word begin is enough to keep it.
      const begins = a >= seg.sourceFrom && to - from >= plan.fps * 0.12;
      if (!begins && to - from < (b - a) * 0.3) return;
      out.push({ index, clip: seg.clip, text: w.text.trim(), from, to });
    });
    previous = seg;
  }
  return out;
}

export type TimedVisual = { visual: Visual; from: number; to: number };

/** Put visuals onto the edited timeline. One that spans a cut carries on across it. */
export function visualsOnTimeline(plan: Timing & Pick<Plan, "visuals">): TimedVisual[] {
  const all = segments(plan);
  return plan.visuals
    .flatMap((visual) => {
      let shown: TimedVisual | undefined;
      for (const seg of all) {
        const a = Math.max(Math.round(visual.start * plan.fps), seg.sourceFrom);
        const b = Math.min(Math.round(visual.end * plan.fps), seg.sourceFrom + seg.frames);
        if (b <= a) {
          if (shown) break;
          continue;
        }
        const from = seg.outFrom + a - seg.sourceFrom;
        shown = { visual, from: shown?.from ?? from, to: from + b - a };
      }
      return shown && shown.to - shown.from >= 5 ? [shown] : [];
    })
    .sort((a, b) => a.from - b.from);
}

/** Zoom every other clip in slightly, which hides the jump where a pause was cut. */
export function alternateZoom(clips: Clip[], zoom: number): Clip[] {
  return clips.map((c, i) => ({ ...c, zoom: i % 2 ? zoom : 1 }));
}

/** Group words into short on-screen captions. */
export function captionPages(plan: Timing & Pick<Plan, "words" | "captions">): CaptionPage[] {
  const words = wordsOnTimeline(plan);
  const pages: CaptionPage[] = [];
  let current: TimedWord[] = [];
  const flush = () => {
    if (current.length) pages.push({ from: current[0]!.from, to: current[current.length - 1]!.to, words: current });
    current = [];
  };
  for (const w of words) {
    const prev = current[current.length - 1];
    if (prev && (w.from - prev.to > plan.fps * 0.5 || /[.!?…]$/.test(prev.text))) flush();
    current.push(w);
    if (current.length >= plan.captions.wordsPerCaption) flush();
  }
  flush();
  // Hold a caption until the next one if the gap is tiny, so text doesn't flicker.
  const end = outputFrames(plan);
  return pages.map((p, i) => {
    const next = pages[i + 1]?.from ?? end;
    return { ...p, to: Math.max(p.from + 1, Math.min(next, p.to + Math.round(plan.fps * 0.35))) };
  });
}

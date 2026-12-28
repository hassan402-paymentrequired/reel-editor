// The "plan" is the whole edit as JSON. Tools change the plan; Remotion turns it into video.
// Everything is timed against the ORIGINAL clip, so cuts can change without breaking captions.

export type Range = { start: number; end: number };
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
};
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
  clips: Range[];
  words: Word[];
  captions: CaptionStyle;
};

export const defaultCaptions: CaptionStyle = {
  enabled: true,
  wordsPerCaption: 2,
  fontSize: 84,
  color: "#FFFFFF",
  highlightColor: "#8B7CFF",
  uppercase: false,
  positionPercent: 68,
};

/** Shortest piece worth keeping, in seconds. */
export const MIN_CLIP = 0.1;

/** Remove a stretch of the original from every clip that contains it. */
export function removeRange(clips: Range[], hole: Range): Range[] {
  return clips.flatMap((c) => {
    if (hole.end <= c.start || hole.start >= c.end) return [c];
    return [
      { start: c.start, end: hole.start },
      { start: hole.end, end: c.end },
    ].filter((part) => part.end - part.start >= MIN_CLIP);
  });
}

/** Bring back a stretch of the original, joining it to the clip it was cut from when possible. */
export function restoreRange(clips: Range[], range: Range): Range[] {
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

export type Segment = { clip: number; sourceFrom: number; frames: number; outFrom: number };
type Timing = Pick<Plan, "clips" | "fps" | "source">;

/** Clips in whole frames, back to back, so nothing drifts out of sync. */
export function segments(plan: Timing): Segment[] {
  const total = Math.floor(plan.source.duration * plan.fps);
  let outFrom = 0;
  return plan.clips.map((c, clip) => {
    const sourceFrom = Math.min(total - 1, Math.max(0, Math.round(c.start * plan.fps)));
    const frames = Math.max(1, Math.min(total, Math.round(c.end * plan.fps)) - sourceFrom);
    const segment = { clip, sourceFrom, frames, outFrom };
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
      // Mostly removed means the viewer won't hear it, so don't caption it.
      if (to - from < (b - a) * 0.3) return;
      out.push({ index, clip: seg.clip, text: w.text.trim(), from, to });
    });
    previous = seg;
  }
  return out;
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

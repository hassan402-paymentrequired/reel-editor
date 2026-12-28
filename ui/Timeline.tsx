import type { PlayerRef } from "@remotion/player";
import { memo, useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { captionPages, MIN_CLIP, outputFrames, segments, type CaptionPage, type Plan, type Range } from "../src/plan.ts";
import type { Patch } from "./api.ts";

export type Selection = { type: "clip"; index: number } | { type: "caption"; words: number[] };
type Props = {
  plan: Plan;
  player: RefObject<PlayerRef | null>;
  selection?: Selection;
  select: (s: Selection | undefined) => void;
  preview: (p: Plan) => void;
  save: (patch: Patch) => Promise<void>;
  busy: RefObject<boolean>;
  split: () => void;
  remove: () => void;
  undo: () => void;
};

const THUMB = { width: 54, height: 72, perRow: 20 };
const PEAKS_PER_SECOND = 50;
const CLIP_HEIGHT = 84;
const PAD = 16;

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** Follow the pointer until it's released. Calls back with the distance moved. */
function drag(e: PointerEvent, onMove: (dx: number, clientX: number) => void, onEnd: (moved: boolean) => void) {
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

/** Pictures on top, sound wave underneath, drawn only for this clip's part of the original. */
const ClipArt = memo(({ clip, scale, thumbs, peaks }: { clip: Range; scale: number; thumbs?: HTMLImageElement; peaks: number[] }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = Math.min(12_000, Math.max(1, Math.round((clip.end - clip.start) * scale)));
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, CLIP_HEIGHT);
    const film = 54;
    const w = (film * THUMB.width) / THUMB.height;
    if (thumbs) {
      const count = Math.floor((thumbs.naturalWidth / THUMB.width) * (thumbs.naturalHeight / THUMB.height));
      for (let x = 0; x < width; x += w) {
        const n = Math.min(count - 1, Math.floor(clip.start + x / scale));
        ctx.drawImage(thumbs, (n % THUMB.perRow) * THUMB.width, Math.floor(n / THUMB.perRow) * THUMB.height, THUMB.width, THUMB.height, x, 0, w, film);
      }
    }
    ctx.fillStyle = "#a99fff";
    const room = CLIP_HEIGHT - film - 4;
    for (let x = 0; x < width; x += 2) {
      const a = Math.floor((clip.start + x / scale) * PEAKS_PER_SECOND);
      const b = Math.max(a + 1, Math.floor((clip.start + (x + 2) / scale) * PEAKS_PER_SECOND));
      let peak = 0;
      for (let i = a; i < b; i++) peak = Math.max(peak, peaks[i] ?? 0);
      const h = Math.max(1, Math.sqrt(peak) * room);
      ctx.fillRect(x, CLIP_HEIGHT - h, 1.4, h);
    }
  }, [clip.start, clip.end, scale, thumbs, peaks, width]);
  return <canvas ref={ref} width={width} height={CLIP_HEIGHT} />;
});

const Playhead = ({ player, plan, scale, scroller }: Pick<Props, "player" | "plan"> & { scale: number; scroller: RefObject<HTMLDivElement | null> }) => {
  const [frame, setFrame] = useState(0);
  const x = PAD + (frame / plan.fps) * scale;
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const update = () => setFrame(p.getCurrentFrame());
    update();
    p.addEventListener("frameupdate", update);
    return () => p.removeEventListener("frameupdate", update);
  }, [player, plan.id]);
  useEffect(() => {
    const el = scroller.current;
    if (el && player.current?.isPlaying() && (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft)) el.scrollLeft = x - 80;
  }, [x, scroller, player]);
  return <div className="playhead" style={{ transform: `translateX(${x}px)` }}><span>{clock(frame / plan.fps)}</span></div>;
};

export const Timeline = ({ plan, player, selection, select, preview, save, busy, split, remove, undo }: Props) => {
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(60);
  const [thumbs, setThumbs] = useState<HTMLImageElement>();
  const [peaks, setPeaks] = useState<number[]>([]);
  const [lift, setLift] = useState<{ index: number; dx: number; to: number }>();
  // While a left edge is dragged, hold everything after it still.
  const [gap, setGap] = useState<{ index: number; seconds: number }>();

  const length = outputFrames(plan) / plan.fps;
  const segs = useMemo(() => segments(plan), [plan]);
  const pages = useMemo(() => captionPages(plan), [plan]);
  const px = (frames: number) => (frames / plan.fps) * scale;

  const fit = () => {
    const room = (scroller.current?.clientWidth ?? 900) - PAD * 2;
    setScale(Math.max(4, Math.min(400, room / Math.max(1, length))));
  };

  useEffect(() => {
    let stale = false;
    setThumbs(undefined);
    setPeaks([]);
    const img = new Image();
    img.onload = () => !stale && setThumbs(img);
    img.src = `/media/${plan.id}/thumbs.jpg`;
    fetch(`/media/${plan.id}/peaks.json`).then((r) => r.json()).then((p) => !stale && setPeaks(p), () => undefined);
    fit();
    return () => void (stale = true);
  }, [plan.id]);

  const xToFrame = (clientX: number) => {
    const el = scroller.current!;
    const x = clientX - el.getBoundingClientRect().left + el.scrollLeft - PAD;
    return Math.max(0, Math.min(outputFrames(plan) - 1, Math.round((x / scale) * plan.fps)));
  };
  const scrub = (e: PointerEvent) => {
    player.current?.pause();
    player.current?.seekTo(xToFrame(e.clientX));
    drag(e, (_, x) => player.current?.seekTo(xToFrame(x)), () => undefined);
  };

  const trim = (e: PointerEvent, index: number, side: "start" | "end") => {
    const original = plan.clips[index]!;
    let clips = plan.clips;
    busy.current = true;
    select({ type: "clip", index });
    drag(
      e,
      (dx) => {
        const next = { ...original };
        if (side === "start") next.start = Math.max(0, Math.min(original.end - MIN_CLIP, original.start + dx / scale));
        else next.end = Math.min(plan.source.duration, Math.max(original.start + MIN_CLIP, original.end + dx / scale));
        clips = plan.clips.map((c, i) => (i === index ? next : c));
        if (side === "start") setGap({ index, seconds: next.start - original.start });
        preview({ ...plan, clips });
      },
      (moved) => {
        setGap(undefined);
        if (moved) void save({ clips });
        else busy.current = false;
      },
    );
  };

  const move = (e: PointerEvent, index: number) => {
    const { clientX } = e;
    let to = index;
    busy.current = true;
    drag(
      e,
      (dx, x) => {
        const at = xToFrame(x);
        // Count the other clips whose middle is left of the pointer.
        to = segs.filter((s) => s.clip !== index && s.outFrom + s.frames / 2 < at).length;
        setLift({ index, dx, to });
      },
      (moved) => {
        setLift(undefined);
        busy.current = false;
        select({ type: "clip", index: moved ? to : index });
        if (!moved) player.current?.seekTo(xToFrame(clientX));
        else if (to !== index) {
          const clips = [...plan.clips];
          const [clip] = clips.splice(index, 1);
          clips.splice(to, 0, clip!);
          void save({ clips });
        }
      },
    );
  };

  const moveCaption = (e: PointerEvent, page: CaptionPage, n: number) => {
    const picked = page.words.map((w) => w.index);
    const first = page.words[0]!;
    const last = page.words[page.words.length - 1]!;
    const home = segs[first.clip]!;
    const end = segs[last.clip]!;
    const before = pages[n - 1]?.words.at(-1);
    const after = pages[n + 1]?.words[0];
    // Stay inside the clip. A neighbour gets shorter to make room, but always keeps a few frames.
    const keep = 3;
    const lo = Math.max(home.outFrom, before ? before.from + keep : 0) - first.from;
    const hi = Math.min(end.outFrom + end.frames, after ? after.to - keep : Infinity) - last.to;
    let words = plan.words;
    busy.current = true;
    select({ type: "caption", words: picked });
    drag(
      e,
      (dx) => {
        const shift = Math.max(Math.min(lo, 0), Math.min(Math.max(hi, 0), (dx / scale) * plan.fps)) / plan.fps;
        const from = plan.words[first.index]!.start + shift;
        const to = plan.words[last.index]!.end + shift;
        words = plan.words.map((w, i) => {
          if (picked.includes(i)) return { ...w, start: Math.max(0, w.start + shift), end: w.end + shift };
          if (i === before?.index && before.clip === first.clip && w.end > from) return { ...w, end: from };
          if (i === after?.index && after.clip === last.clip && w.start < to) return { ...w, start: to };
          return w;
        });
        preview({ ...plan, words });
      },
      (moved) => {
        if (moved && words !== plan.words) void save({ words });
        else {
          busy.current = false;
          player.current?.seekTo(page.from);
        }
      },
    );
  };

  const step = [0.5, 1, 2, 5, 10, 30, 60, 120].find((s) => s * scale >= 64) ?? 300;
  const ticks = Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step);
  const others = lift ? segs.filter((s) => s.clip !== lift.index) : [];
  const dropAt = lift && (lift.to < others.length ? others[lift.to]!.outFrom : outputFrames(plan));

  return (
    <div className="timeline">
      <div className="tools">
        <button onClick={() => player.current?.toggle()}>Play / pause</button>
        <button onClick={split} title="S">Split</button>
        <button onClick={remove} disabled={!selection} title="Delete">{selection?.type === "caption" ? "Hide caption" : "Delete"}</button>
        <button onClick={undo} title="Cmd+Z">Undo</button>
        <span className="hint">Space plays, S splits, Delete removes</span>
        <span className="length">{clock(length)}</span>
        <label className="zoom">Zoom <input type="range" min={4} max={400} value={scale} onChange={(e) => setScale(Number(e.target.value))} /></label>
        <button onClick={fit}>Fit</button>
      </div>
      <div className="scroller" ref={scroller}>
        <div className="tracks" style={{ width: length * scale + PAD * 2 + 200 }} onPointerDown={(e) => { select(undefined); scrub(e); }}>
          <div className="ruler">
            {ticks.map((t) => <span key={t} style={{ left: PAD + t * scale }}>{t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : `${t}s`}</span>)}
          </div>
          <div className="track captions">
            {pages.map((p, n) => {
              const words = p.words.map((w) => w.index);
              const on = selection?.type === "caption" && selection.words.some((i) => words.includes(i));
              return (
                <div key={n} className={`caption ${on ? "on" : ""}`} style={{ left: PAD + px(p.from), width: Math.max(4, px(p.to - p.from) - 2) }} onPointerDown={(e) => moveCaption(e, p, n)}>
                  {p.words.map((w) => w.text).join(" ")}
                </div>
              );
            })}
            {!pages.length && <span className="empty">Captions show up here after you press Make captions</span>}
          </div>
          <div className="track clips">
            {segs.map((s, i) => {
              const lifted = lift?.index === i;
              const offset = gap && i >= gap.index ? gap.seconds * scale : 0;
              const on = selection?.type === "clip" && selection.index === i;
              return (
                <div
                  key={i}
                  className={`clip ${on ? "on" : ""} ${lifted ? "lifted" : ""}`}
                  style={{ left: PAD + px(s.outFrom) + offset, width: Math.max(3, px(s.frames) - 2), transform: lifted ? `translateX(${lift.dx}px)` : undefined }}
                  onPointerDown={(e) => move(e, i)}
                >
                  <ClipArt clip={plan.clips[i]!} scale={scale} thumbs={thumbs} peaks={peaks} />
                  <i className="edge left" onPointerDown={(e) => trim(e, i, "start")} />
                  <i className="edge right" onPointerDown={(e) => trim(e, i, "end")} />
                </div>
              );
            })}
            {dropAt !== undefined && <div className="drop" style={{ left: PAD + px(dropAt) - 2 }} />}
          </div>
          <Playhead player={player} plan={plan} scale={scale} scroller={scroller} />
        </div>
      </div>
    </div>
  );
};

// The slow edits, shared by Claude's tools and the timeline's buttons.
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { enqueue, type Job } from "./jobs.ts";
import { findSilences, normalise, timelineArt, transcribe } from "./media.ts";
import { defaultCaptions, outputFrames, removeRange, type Plan } from "./plan.ts";
import { renderVideo } from "./render.ts";
import { changePlan, createPlan, loadPlan, projectDir } from "./store.ts";

export const SHAPES = { vertical: [1080, 1920], square: [1080, 1080], horizontal: [1920, 1080] } as const;
export type Shape = keyof typeof SHAPES;

const seconds = (n: number) => `${n.toFixed(1)}s`;
const editedLength = (p: Plan) => outputFrames(p) / p.fps;

export function describe(p: Plan, withClips = false): string {
  const line = `${p.id}: ${p.width}x${p.height}, original ${seconds(p.source.duration)}, edited ${seconds(editedLength(p))}, ${p.clips.length} clips, ${p.words.length} words, captions ${p.captions.enabled ? "on" : "off"}`;
  if (!withClips) return line;
  return [line, ...p.clips.map((c, i) => `  clip ${i}: ${c.start.toFixed(2)} to ${c.end.toFixed(2)}`)].join("\n");
}

export function transcript(p: Plan): string {
  if (!p.words.length) return "No transcript yet. Run transcribe.";
  const lines: string[] = [];
  let line = "";
  p.words.forEach((w, i) => {
    if (!line) line = `[${w.start.toFixed(2)}]`;
    line += ` ${i}:${w.text}`;
    const next = p.words[i + 1];
    if (/[.!?]$/.test(w.text) || (next && next.start - w.end > 0.7) || line.length > 160) {
      lines.push(line);
      line = "";
    }
  });
  if (line) lines.push(line);
  return `Each word is number:text, and [seconds] is when the line starts.\n${lines.join("\n")}`;
}

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") || "video";

export async function importVideo(opts: { file: string; name?: string; shape: Shape; deleteAfter?: boolean }): Promise<Job> {
  const input = path.resolve(opts.file.replace(/^~(?=\/|$)/, homedir()));
  if (!existsSync(input)) throw new Error(`Can't find ${input}`);
  const name = opts.name ?? path.parse(input).name;
  let id = slug(name);
  for (let n = 2; existsSync(projectDir(id)); n++) id = `${slug(name)}-${n}`;
  const dir = projectDir(id);
  await mkdir(dir, { recursive: true });
  const [width, height] = SHAPES[opts.shape];
  return enqueue(`Import of ${id}`, async (progress) => {
    try {
      const file = path.join(dir, "source.mp4");
      const { warning, ...info } = await normalise(input, file, 30, progress);
      await timelineArt(file, dir, info.duration);
      const plan: Plan = {
        id, name, createdAt: new Date().toISOString(), version: 1, fps: 30, width, height,
        source: { file: "source.mp4", original: input, ...info },
        clips: [{ start: 0, end: info.duration }], words: [], captions: { ...defaultCaptions },
      };
      await createPlan(plan);
      return `Imported. ${describe(plan)}${warning ? `\nWarning: ${warning}` : ""}`;
    } catch (e) {
      await rm(dir, { recursive: true, force: true });
      throw e;
    } finally {
      if (opts.deleteAfter) await rm(input, { force: true });
    }
  });
}

export async function cutSilence(id: string, opts: { minSilence: number; padding: number; thresholdDb?: number }): Promise<Job> {
  const { source } = await loadPlan(id);
  return enqueue(`Silence cut of ${id}`, async () => {
    const { cuts, threshold } = await findSilences(projectDir(id), source.duration, opts);
    if (!cuts.length) return `No pauses found at ${threshold} dB. Try a higher threshold, such as ${threshold + 6}.`;
    let before = 0;
    const after = await changePlan(id, (p) => {
      before = editedLength(p);
      const clips = cuts.reduce(removeRange, p.clips);
      if (!clips.length) throw new Error(`At ${threshold} dB the whole clip counts as silence. Try a lower threshold.`);
      return { ...p, clips };
    });
    return `Cut pauses at ${threshold} dB: ${seconds(before)} is now ${seconds(editedLength(after))}.`;
  });
}

export async function transcribeProject(id: string, language: string, hint?: string): Promise<Job> {
  const { source } = await loadPlan(id);
  return enqueue(`Transcription of ${id}`, async (progress) => {
    const dir = projectDir(id);
    const words = await transcribe(path.join(dir, source.file), dir, language, hint, progress);
    if (!words.length) return "No speech was found in this clip.";
    return transcript(await changePlan(id, (p) => ({ ...p, words })));
  });
}

export async function renderProject(id: string): Promise<Job> {
  await loadPlan(id);
  return enqueue(`Render of ${id}`, async (progress) => {
    const plan = await loadPlan(id);
    let n = 1;
    const out = () => path.join(projectDir(id), `${id}-v${n}.mp4`);
    while (existsSync(out())) n++;
    try {
      await renderVideo(plan, out(), progress);
    } catch (e) {
      await rm(out(), { force: true });
      throw e;
    }
    return `Finished: ${out()} (${seconds(editedLength(plan))})`;
  });
}

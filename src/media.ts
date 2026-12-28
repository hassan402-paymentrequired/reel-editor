import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Range, Word } from "./plan.ts";
import { MODELS } from "./store.ts";

// Claude Desktop starts us without the terminal's PATH, so look in Homebrew's folders too.
const EXTRA_BIN = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
export function findBinary(name: string): string | undefined {
  const dirs = [...(process.env.PATH ?? "").split(path.delimiter), ...EXTRA_BIN];
  return dirs.filter(Boolean).map((d) => path.join(d, name)).find(existsSync);
}

export const MODEL_FILE = process.env.WHISPER_MODEL ?? path.join(MODELS, "ggml-large-v3-turbo-q5_0.bin");

function run(name: string, args: string[], onStderr?: (text: string) => void): Promise<{ stdout: string; stderr: string }> {
  const bin = findBinary(name);
  if (!bin) return Promise.reject(new Error(`${name} is not installed. Run "npm run setup" in the reel-editor folder.`));
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => {
      stderr += d;
      onStderr?.(d);
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`${name} stopped with an error:\n${stderr.trim().slice(-800)}`)),
    );
  });
}

type Stream = {
  codec_type: string; width?: number; height?: number; duration?: string; color_transfer?: string;
  side_data_list?: { rotation?: number }[];
};
export async function probe(file: string) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]);
  const data = JSON.parse(stdout) as { streams: Stream[]; format: { duration?: string } };
  const video = data.streams.find((s) => s.codec_type === "video");
  if (!video?.width || !video.height) throw new Error("That file has no video in it.");
  const rotation = Math.abs(video.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0);
  const sideways = rotation % 180 === 90;
  return {
    duration: Number(video.duration ?? data.format.duration ?? 0),
    width: sideways ? video.height : video.width,
    height: sideways ? video.width : video.height,
    hdr: ["arib-std-b67", "smpte2084"].includes(video.color_transfer ?? ""),
    hasAudio: data.streams.some((s) => s.codec_type === "audio"),
  };
}

/** Phone clips have uneven frame rates, rotation flags and HDR. Turn them into one predictable format. */
export async function normalise(input: string, output: string, fps: number, progress: (f: number) => void) {
  const info = await probe(input);
  if (!info.hasAudio) throw new Error("That clip has no sound, and this editor needs speech to work with.");
  const filters: string[] = [];
  let warning: string | undefined;
  if (info.hdr) {
    const { stdout } = await run("ffmpeg", ["-hide_banner", "-filters"]);
    if (/\szscale\s/.test(stdout)) {
      filters.push("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv");
    } else {
      warning = "This clip is HDR and your ffmpeg can't convert it, so colours may look washed out. Turn off HDR Video in the phone's camera settings.";
    }
  }
  // Shrink 4K so the short side is 1080 at most; never enlarge.
  filters.push("scale='if(lt(iw,ih),min(1080,iw),-2)':'if(lt(iw,ih),-2,min(1080,ih))'", "scale=trunc(iw/2)*2:trunc(ih/2)*2", `fps=${fps}`, "format=yuv420p");
  await run(
    "ffmpeg",
    ["-y", "-i", input, "-map", "0:v:0", "-map", "0:a:0", "-vf", filters.join(","),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-g", String(fps),
      "-af", "aresample=async=1:first_pts=0", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
      "-movflags", "+faststart", output],
    (text) => {
      const t = /time=(\d+):(\d+):([\d.]+)/.exec(text);
      if (t && info.duration) progress((Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3])) / info.duration);
    },
  );
  const out = await probe(output);
  return { duration: out.duration, width: out.width, height: out.height, warning };
}

export const THUMB = { width: 54, height: 72, perRow: 20 };
export const PEAKS_PER_SECOND = 50;

/** Pictures and a sound wave for the timeline to draw. */
export async function timelineArt(file: string, dir: string, duration: number) {
  const rows = Math.max(1, Math.ceil(Math.ceil(duration) / THUMB.perRow));
  const { width, height, perRow } = THUMB;
  await run("ffmpeg", ["-y", "-i", file, "-vf",
    `fps=1:round=up,scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},tile=${perRow}x${rows}`,
    "-frames:v", "1", "-q:v", "4", path.join(dir, "thumbs.jpg")]);
  const pcm = path.join(dir, "wave.pcm");
  await run("ffmpeg", ["-y", "-i", file, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", pcm]);
  const data = await readFile(pcm);
  await rm(pcm, { force: true });
  const step = 8000 / PEAKS_PER_SECOND;
  const peaks: number[] = [];
  for (let i = 0; i * 2 + 1 < data.length; i++) {
    const bucket = Math.floor(i / step);
    peaks[bucket] = Math.max(peaks[bucket] ?? 0, Math.abs(data.readInt16LE(i * 2)) / 32768);
  }
  await writeFile(path.join(dir, "peaks.json"), JSON.stringify(peaks.map((p) => Math.round(p * 10_000) / 10_000)));
}

const toDb = (peak: number) => 20 * Math.log10(Math.max(peak, 0.001));

/** Set the cut-off between this clip's own background noise and its speech, so noisy rooms work too. */
export function autoThreshold(peaks: number[]): number {
  const sorted = [...peaks].sort((a, b) => a - b);
  const at = (q: number) => toDb(sorted[Math.floor(q * (sorted.length - 1))] ?? 0);
  const noise = at(0.1);
  return Math.round(noise + 0.35 * (at(0.9) - noise));
}

export function findPauses(peaks: number[], duration: number, thresholdDb: number, minSilence: number): Range[] {
  const pauses: Range[] = [];
  let start: number | undefined;
  for (let i = 0; i <= peaks.length; i++) {
    const quiet = i < peaks.length && toDb(peaks[i]!) < thresholdDb;
    if (quiet) start ??= i;
    // A single loud blip, like a click, doesn't end a pause.
    else if (start !== undefined && !(i + 1 < peaks.length && toDb(peaks[i + 1]!) < thresholdDb)) {
      const end = i === peaks.length ? duration : i / PEAKS_PER_SECOND;
      pauses.push({ start: start / PEAKS_PER_SECOND, end });
      start = undefined;
    }
  }
  return pauses.filter((p) => p.end - p.start >= minSilence);
}

export async function findSilences(dir: string, duration: number, opts: { thresholdDb?: number; minSilence: number; padding: number }) {
  const peaks = JSON.parse(await readFile(path.join(dir, "peaks.json"), "utf8")) as number[];
  const threshold = opts.thresholdDb ?? autoThreshold(peaks);
  const cuts = findPauses(peaks, duration, threshold, opts.minSilence)
    // Leave a little air around speech, but none is needed at the very start or end of the clip.
    .map((s) => ({
      start: s.start <= 0.01 ? 0 : s.start + opts.padding,
      end: s.end >= duration - 0.05 ? duration : s.end - opts.padding,
    }))
    .filter((s) => s.end - s.start > 0.08);
  return { cuts, threshold };
}

type WhisperJson = { transcription: { text: string; offsets: { from: number; to: number } }[] };
export function parseWhisper(json: WhisperJson): Word[] {
  const words: Word[] = [];
  for (const { text, offsets } of json.transcription) {
    const clean = text.trim();
    // Skip notes like [Music] or (laughs).
    if (!clean || /^[[(].*[\])]$/.test(clean)) continue;
    const prev = words[words.length - 1];
    // Loose punctuation belongs to the word before it.
    if (prev && /^[\p{P}]+$/u.test(clean)) {
      prev.text += clean;
      prev.end = offsets.to / 1000;
    } else words.push({ text: clean, start: offsets.from / 1000, end: offsets.to / 1000 });
  }
  return words;
}

export async function transcribe(file: string, dir: string, language: string, hint: string | undefined, progress: (f: number) => void): Promise<Word[]> {
  if (!existsSync(MODEL_FILE)) throw new Error(`The speech model is missing. Run "npm run setup" in the reel-editor folder.`);
  const wav = path.join(dir, "speech.wav");
  const out = path.join(dir, "speech");
  await run("ffmpeg", ["-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav]);
  try {
    await run(
      "whisper-cli",
      ["-m", MODEL_FILE, "-f", wav, "-l", language, "-ml", "1", "-sow", "-oj", "-of", out, "-pp", ...(hint ? ["--prompt", hint] : [])],
      (text) => {
        const p = /progress\s*=\s*(\d+)%/.exec(text);
        if (p) progress(Number(p[1]) / 100);
      },
    );
    return parseWhisper(JSON.parse(await readFile(`${out}.json`, "utf8")) as WhisperJson);
  } finally {
    await rm(wav, { force: true });
    await rm(`${out}.json`, { force: true });
  }
}

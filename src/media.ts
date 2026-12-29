import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// Claude Desktop starts us without the terminal's PATH, so look in Homebrew's folders too.
const EXTRA_BIN = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
export function findBinary(name: string): string | undefined {
  const dirs = [...(process.env.PATH ?? "").split(path.delimiter), ...EXTRA_BIN];
  return dirs.filter(Boolean).map((d) => path.join(d, name)).find(existsSync);
}

export function run(name: string, args: string[], onStderr?: (text: string) => void): Promise<{ stdout: string; stderr: string }> {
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

export const PEAKS_PER_SECOND = 50;

/** A cover picture for the library and a sound wave for the timeline. */
export async function timelineArt(file: string, dir: string, duration: number) {
  await run("ffmpeg", ["-y", "-ss", String(Math.min(1, duration / 2)), "-i", file, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "3", path.join(dir, "poster.jpg")]);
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

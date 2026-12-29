import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mediaFile, sendFile } from "./files.ts";
import { run } from "./media.ts";
import type { Plan } from "./plan.ts";

const entryPoint = path.join(path.dirname(fileURLToPath(import.meta.url)), "../remotion/index.ts");
const browserExecutable = process.env.REEL_EDITOR_BROWSER ?? null;

let bundled: Promise<string> | undefined;
function getBundle() {
  bundled ??= bundle({ entryPoint }).catch((e) => {
    bundled = undefined;
    throw e;
  });
  return bundled;
}

/** Lend this project's media to the renderer, on this machine only, for as long as the render lasts. */
async function withMedia<T>(id: string, fn: (url: string) => Promise<T>): Promise<T> {
  const server = createServer((req, res) => {
    const file = mediaFile(id, (req.url ?? "").split("/").filter(Boolean));
    if (file) void sendFile(req, res, file);
    else res.writeHead(404).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    return await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

async function prepare(plan: Plan, mediaUrl: string) {
  await ensureBrowser({ browserExecutable });
  const serveUrl = await getBundle();
  const inputProps = { plan, mediaUrl };
  const composition = await selectComposition({ serveUrl, id: "Reel", inputProps, browserExecutable });
  return { serveUrl, inputProps, composition, browserExecutable };
}

export function renderVideo(plan: Plan, output: string, progress: (f: number) => void): Promise<void> {
  return withMedia(plan.id, async (url) => {
    await renderMedia({
      ...(await prepare(plan, url)),
      codec: "h264",
      crf: 18,
      audioBitrate: "192k",
      outputLocation: output,
      onProgress: (p) => progress(p.progress),
    });
  });
}

/** Several frames in one picture, left to right then down, for checking movement. */
export function renderSheet(plan: Plan, frames: number[], dir: string, output: string): Promise<void> {
  return withMedia(plan.id, async (url) => {
    const ready = await prepare(plan, url);
    const file = (i: number | string) => path.join(dir, `sheet-${i}.jpg`);
    try {
      for (let i = 0; i < frames.length; i += 3) {
        await Promise.all(frames.slice(i, i + 3).map((frame, n) => renderStill({ ...ready, frame, output: file(i + n), imageFormat: "jpeg", jpegQuality: 80, scale: 0.35 })));
      }
      await run("ffmpeg", ["-y", "-i", file("%d"), "-vf", `tile=3x${Math.ceil(frames.length / 3)}:padding=8`, "-frames:v", "1", "-q:v", "3", output]);
    } finally {
      await Promise.all(frames.map((_, i) => rm(file(i), { force: true })));
    }
  });
}

export function renderFrame(plan: Plan, frame: number, output: string): Promise<void> {
  return withMedia(plan.id, async (url) => {
    await renderStill({ ...(await prepare(plan, url)), frame, output, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5 });
  });
}

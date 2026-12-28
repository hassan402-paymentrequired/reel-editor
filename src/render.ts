import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sendFile } from "./files.ts";
import type { Plan } from "./plan.ts";
import { projectDir } from "./store.ts";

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

/** Lend this one clip to the renderer, on this machine only, for as long as the render lasts. */
async function withClip<T>(file: string, fn: (url: string) => Promise<T>): Promise<T> {
  const server = createServer((req, res) => void sendFile(req, res, file));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    return await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}/clip.mp4`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

async function prepare(plan: Plan, clipUrl: string) {
  await ensureBrowser({ browserExecutable });
  const serveUrl = await getBundle();
  const inputProps = { plan, clipUrl };
  const composition = await selectComposition({ serveUrl, id: "Reel", inputProps, browserExecutable });
  return { serveUrl, inputProps, composition, browserExecutable };
}

export function renderVideo(plan: Plan, output: string, progress: (f: number) => void): Promise<void> {
  return withClip(path.join(projectDir(plan.id), plan.source.file), async (url) => {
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

export function renderFrame(plan: Plan, frame: number, output: string): Promise<void> {
  return withClip(path.join(projectDir(plan.id), plan.source.file), async (url) => {
    await renderStill({ ...(await prepare(plan, url)), frame, output, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5 });
  });
}

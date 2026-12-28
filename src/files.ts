import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectDir } from "./store.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".json": "application/json", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".gif": "image/gif", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".aac": "audio/aac", ".ogg": "audio/ogg",
};
export const IMAGE_TYPES = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
export const AUDIO_TYPES = [".mp3", ".m4a", ".wav", ".aac", ".ogg"];

const sounds = path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/sounds");

/** The file behind a media address, or undefined if it isn't one a project may show. */
export function mediaFile(id: string, name: string[]): string | undefined {
  const [a, b] = name;
  if (name.length === 1 && a && /^(source\.mp4|poster\.jpg|peaks\.json|[a-z0-9-]+-v\d+\.mp4)$/.test(a)) return path.join(projectDir(id), a);
  if (name.length === 2 && b && a === "sounds" && /^[a-z]+\.wav$/.test(b)) return path.join(sounds, b);
  if (name.length === 2 && b && a === "files" && /^[a-z0-9-]+\.[a-z0-9]+$/.test(b)) return path.join(projectDir(id), "files", b);
  return undefined;
}

/** Copy target for a picture or song added to a project. */
export async function newProjectFile(id: string, originalName: string, allowed: string[]): Promise<{ name: string; file: string }> {
  const ext = path.extname(originalName).toLowerCase();
  if (!allowed.includes(ext)) throw new Error(`Use one of these file types: ${allowed.join(", ")}`);
  const dir = path.join(projectDir(id), "files");
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID().slice(0, 8)}${ext}`;
  return { name, file: path.join(dir, name) };
}

/** Send a file, honouring range requests so video can seek. */
export async function sendFile(req: IncomingMessage, res: ServerResponse, file: string) {
  const size = await stat(file).then((s) => s.size, () => undefined);
  if (size === undefined) return void res.writeHead(404).end();
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) return void res.writeHead(416, { "content-range": `bytes */${size}` }).end();
  res.writeHead(range ? 206 : 200, {
    "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
    "content-length": end - start + 1,
    "accept-ranges": "bytes",
    ...(range ? { "content-range": `bytes ${start}-${end}/${size}` } : {}),
  });
  if (req.method === "HEAD") return void res.end();
  const stream = createReadStream(file, { start, end });
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

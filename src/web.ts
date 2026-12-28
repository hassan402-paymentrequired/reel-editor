// The timeline: a small web app served only to this computer.
import { spawn } from "node:child_process";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { cutSilence, importVideo, renderProject, SHAPES, transcribeProject, type Shape } from "./actions.ts";
import { AUDIO_TYPES, IMAGE_TYPES, mediaFile, newProjectFile, sendFile } from "./files.ts";
import { recentJobs, type Job } from "./jobs.ts";
import { MIN_CLIP, outputFrames } from "./plan.ts";
import { PatchSchema } from "./schema.ts";
import { changePlan, HOME, listPlans, loadPlan, undo, VersionConflict } from "./store.ts";

const PORT = Number(process.env.REEL_EDITOR_PORT ?? 4310);
const app = path.join(path.dirname(fileURLToPath(import.meta.url)), "../dist");

async function readBody(req: IncomingMessage): Promise<unknown> {
  let body = "";
  for await (const chunk of req.setEncoding("utf8")) {
    body += chunk;
    if (body.length > 20_000_000) throw new Error("Too much data");
  }
  return body ? JSON.parse(body) : {};
}

const json = (res: ServerResponse, value: unknown, status = 200) =>
  void res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(value));
const started = (res: ServerResponse, job: Job) => json(res, { job: job.id }, 202);

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const method = req.method === "HEAD" ? "GET" : req.method;

  if (method === "GET" && parts[0] === "media" && parts[1]) {
    const file = mediaFile(parts[1], parts.slice(2));
    return file ? sendFile(req, res, file) : void res.writeHead(404).end();
  }
  if (method === "GET" && parts[0] !== "api") {
    if (!existsSync(app)) throw new Error('The editor hasn\'t been built yet. Run "npm run build" in the reel-editor folder.');
    const file = path.join(app, ...(parts.length ? parts : ["index.html"]));
    return file.startsWith(app + path.sep) ? sendFile(req, res, file) : void res.writeHead(404).end();
  }
  if (parts[0] !== "api") return void res.writeHead(404).end();

  if (method === "GET" && parts[1] === "health") return json(res, { app: "reel-editor" });
  if (method === "GET" && parts[1] === "jobs") return json(res, recentJobs());
  if (method === "POST" && parts[1] === "import") {
    const original = path.basename(url.searchParams.get("name") ?? "video.mp4");
    const shape = (url.searchParams.get("shape") ?? "vertical") as Shape;
    if (!(shape in SHAPES)) throw new Error("Unknown shape");
    const uploads = path.join(HOME, "uploads");
    await mkdir(uploads, { recursive: true });
    const file = path.join(uploads, `${Date.now()}${path.extname(original).replace(/[^.\w]/g, "")}`);
    try {
      await pipeline(req, createWriteStream(file));
    } catch (e) {
      await rm(file, { force: true });
      throw e;
    }
    return started(res, await importVideo({ file, name: path.parse(original).name, shape, deleteAfter: true }));
  }
  if (parts[1] === "projects") {
    const id = parts[2];
    if (method === "GET" && !id) return json(res, (await listPlans()).map((p) => ({ id: p.id, name: p.name, createdAt: p.createdAt, seconds: outputFrames(p) / p.fps, width: p.width, height: p.height })));
    if (id && method === "GET") return json(res, await loadPlan(id));
    if (id && method === "PATCH") {
      const { version, ...patch } = PatchSchema.parse(await readBody(req));
      return json(res, await changePlan(id, (p) => {
        const ok = (r: { start: number; end: number }) => r.end - r.start >= MIN_CLIP - 0.001 && r.end <= p.source.duration + 0.001;
        if (patch.clips && !patch.clips.every(ok)) throw new Error("A clip is outside the original video");
        return { ...p, clips: patch.clips ?? p.clips, words: patch.words ?? p.words, captions: { ...p.captions, ...patch.captions },
          name: patch.name ?? p.name, visuals: patch.visuals ?? p.visuals, look: { ...p.look, ...patch.look }, music: patch.music === undefined ? p.music : patch.music };
      }, version));
    }
    if (id && method === "POST" && parts[3] === "files") {
      await loadPlan(id);
      const target = await newProjectFile(id, url.searchParams.get("name") ?? "", url.searchParams.get("kind") === "music" ? AUDIO_TYPES : IMAGE_TYPES);
      await pipeline(req, createWriteStream(target.file));
      return json(res, { file: target.name });
    }
    if (id && method === "POST") {
      const body = (await readBody(req)) as { language?: string };
      if (parts[3] === "undo") return json(res, await undo(id));
      if (parts[3] === "silence") return started(res, await cutSilence(id, { minSilence: 0.45, padding: 0.1 }));
      if (parts[3] === "transcribe") return started(res, await transcribeProject(id, /^[a-z]{2,4}$/.test(body.language ?? "") ? body.language! : "en"));
      if (parts[3] === "render") return started(res, await renderProject(id));
    }
  }
  json(res, { error: "Not found" }, 404);
}

/** Start the timeline, or reuse the one that's already running. Returns its address. */
export async function startWeb(): Promise<string> {
  const address = `http://localhost:${PORT}`;
  const hosts = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
  const server = createServer((req, res) => {
    // Only pages from this app may talk to it, so other websites can't touch your projects.
    const origin = req.headers.origin;
    if (!hosts.has(req.headers.host ?? "") || (origin && !hosts.has(origin.replace(/^http:\/\//, "")))) return void res.writeHead(403).end();
    route(req, res).catch((e: unknown) => {
      if (res.headersSent) return void res.destroy();
      const message = e instanceof z.ZodError ? "That edit isn't valid" : e instanceof Error ? e.message : String(e);
      json(res, { error: message }, e instanceof VersionConflict ? 409 : 400);
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", (e: NodeJS.ErrnoException) => {
      if (e.code !== "EADDRINUSE") return reject(e);
      fetch(`${address}/api/health`).then((r) => r.json()).then(
        (h: { app?: string }) => (h.app === "reel-editor" ? resolve() : reject(new Error(`Port ${PORT} is used by another app. Set REEL_EDITOR_PORT to a free one.`))),
        () => reject(new Error(`Port ${PORT} is used by another app. Set REEL_EDITOR_PORT to a free one.`)),
      );
    });
    server.listen(PORT, "127.0.0.1", resolve);
  });
  return address;
}

export function openBrowser(url: string) {
  const command = process.platform === "darwin" ? "open" : "xdg-open";
  spawn(command, [url], { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
}

// The timeline: a small web app served only to this computer.
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { cutSilence, importVideo, renderProject, SHAPES, transcribeProject, type Shape } from "./actions.ts";
import { sendFile } from "./files.ts";
import { recentJobs, type Job } from "./jobs.ts";
import { MIN_CLIP } from "./plan.ts";
import { changePlan, HOME, listPlans, loadPlan, projectDir, undo, VersionConflict } from "./store.ts";

const PORT = Number(process.env.REEL_EDITOR_PORT ?? 4310);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Patch = z.object({
  version: z.number().int(),
  clips: z.array(z.object({ start: z.number().min(0), end: z.number() })).min(1).optional(),
  words: z.array(z.object({ text: z.string().max(200), start: z.number().min(0), end: z.number() })).optional(),
  captions: z.object({
    enabled: z.boolean(), wordsPerCaption: z.number().int().min(1).max(8), fontSize: z.number().min(24).max(220),
    color: hex, highlightColor: hex, uppercase: z.boolean(), positionPercent: z.number().min(5).max(95),
  }).partial().optional(),
});

const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reel editor</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

async function buildApp() {
  const result = await build({
    entryPoints: [path.join(root, "ui/main.tsx")],
    outfile: "app.js", bundle: true, write: false, minify: true, jsx: "automatic", logLevel: "silent",
    loader: { ".woff2": "dataurl", ".woff": "empty" },
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const get = (ext: string) => result.outputFiles.find((f) => f.path.endsWith(ext))?.text ?? "";
  return { js: get(".js"), css: get(".css") };
}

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

let app: ReturnType<typeof buildApp> | undefined;

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const method = req.method === "HEAD" ? "GET" : req.method;

  if (method === "GET" && !parts.length) return void res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(HTML);
  if (method === "GET" && (parts[0] === "app.js" || parts[0] === "app.css")) {
    const files = await (app ??= buildApp());
    const js = parts[0] === "app.js";
    return void res.writeHead(200, { "content-type": js ? "text/javascript; charset=utf-8" : "text/css; charset=utf-8" }).end(js ? files.js : files.css);
  }
  if (method === "GET" && parts[0] === "media" && parts.length === 3) {
    const [, id, file] = parts as [string, string, string];
    if (!/^(source\.mp4|thumbs\.jpg|peaks\.json|[a-z0-9-]+-v\d+\.mp4)$/.test(file)) return void res.writeHead(404).end();
    return sendFile(req, res, path.join(projectDir(id), file));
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
    if (method === "GET" && !id) return json(res, (await listPlans()).map(({ id, name }) => ({ id, name })));
    if (id && method === "GET") return json(res, await loadPlan(id));
    if (id && method === "PATCH") {
      const { version, ...patch } = Patch.parse(await readBody(req));
      return json(res, await changePlan(id, (p) => {
        const ok = (r: { start: number; end: number }) => r.end - r.start >= MIN_CLIP - 0.001 && r.end <= p.source.duration + 0.001;
        if (patch.clips && !patch.clips.every(ok)) throw new Error("A clip is outside the original video");
        return { ...p, clips: patch.clips ?? p.clips, words: patch.words ?? p.words, captions: { ...p.captions, ...patch.captions } };
      }, version));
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

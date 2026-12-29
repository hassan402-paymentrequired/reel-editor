import { ensureBrowser } from "@remotion/renderer";
import { createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { findBinary } from "../src/media.ts";
import { MODEL_FILE } from "../src/speech.ts";
import { PROJECTS } from "../src/store.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODEL_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin";
const fail = (message: string): never => {
  console.error(`\n✗ ${message}`);
  process.exit(1);
};

// 1. Programs
const missing = [["ffmpeg", "ffmpeg"], ["ffprobe", "ffmpeg"], ["whisper-cli", "whisper-cpp"]].filter(([bin]) => !findBinary(bin!));
if (missing.length) fail(`Missing tools. Run this, then "npm run setup" again:\n\n  brew install ${[...new Set(missing.map(([, pkg]) => pkg))].join(" ")}`);
console.log("✓ ffmpeg and whisper found");

// 2. Speech model
await mkdir(PROJECTS, { recursive: true });
if (!existsSync(MODEL_FILE)) {
  console.log("Downloading the speech model (about 550 MB, one time only)...");
  await mkdir(path.dirname(MODEL_FILE), { recursive: true });
  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) fail(`Model download failed (${res.status}). Try again later.`);
  const total = Number(res.headers.get("content-length") ?? 0);
  let done = 0;
  let shown = -1;
  const counter = new Transform({
    transform(chunk: Buffer, _enc, next) {
      done += chunk.length;
      const percent = total ? Math.floor((done / total) * 20) * 5 : 0;
      if (percent !== shown) console.log(`  ${(shown = percent)}%`);
      next(null, chunk);
    },
  });
  const part = `${MODEL_FILE}.part`;
  await pipeline(Readable.fromWeb(res.body as never), counter, createWriteStream(part));
  if (total && done !== total) fail("The model download was cut short. Run setup again.");
  await rename(part, MODEL_FILE);
}
console.log("✓ speech model ready");

// 3. The headless browser Remotion draws frames with
await ensureBrowser({ browserExecutable: process.env.REEL_EDITOR_BROWSER ?? null });
console.log("✓ renderer ready");

// 4. The timeline
await build({ configFile: path.join(root, "vite.config.ts"), logLevel: "warn" });
console.log("✓ timeline built");

// 5. Tell the Claude desktop app about this server
const entry = { command: process.execPath, args: [path.join(root, "node_modules/tsx/dist/cli.mjs"), path.join(root, "src/server.ts")] };
const config =
  process.env.CLAUDE_CONFIG ??
  (process.platform === "darwin" ? path.join(homedir(), "Library/Application Support/Claude/claude_desktop_config.json") : undefined);
if (!config) {
  console.log("\nAdd this to your Claude desktop config under mcpServers:\n", JSON.stringify({ "reel-editor": entry }, null, 2));
} else {
  let current: Record<string, unknown> = {};
  if (existsSync(config)) {
    try {
      current = JSON.parse(await readFile(config, "utf8")) as Record<string, unknown>;
    } catch {
      fail(`Your Claude config isn't valid JSON, so I left it alone: ${config}`);
    }
    await copyFile(config, `${config}.backup`);
  }
  current.mcpServers = { ...(current.mcpServers as object | undefined), "reel-editor": entry };
  await mkdir(path.dirname(config), { recursive: true });
  await writeFile(config, JSON.stringify(current, null, 2));
  console.log("✓ connected to the Claude desktop app");
  console.log("\nDone. Quit Claude completely (Cmd+Q), open it again, and say:\n  Edit ~/Downloads/myclip.mov with reel-editor");
}

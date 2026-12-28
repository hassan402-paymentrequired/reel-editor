// stdout belongs to the MCP protocol, so any stray library logging goes to stderr.
console.log = console.info = console.debug = console.error;

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { addFile, cutSilence, describe, importVideo, renderProject, transcribeProject, transcript } from "./actions.ts";
import { randomUUID } from "node:crypto";
import { AUDIO_TYPES, IMAGE_TYPES } from "./files.ts";
import { enqueue, getJob, report } from "./jobs.ts";
import { alternateZoom, outputFrames, removeRange, restoreRange, type Plan, type Range, type Visual } from "./plan.ts";
import { renderFrame } from "./render.ts";
import { hex, Placement, SoundSchema, VisualContentSchema } from "./schema.ts";
import { changePlan, listPlans, loadPlan, projectDir, undo } from "./store.ts";
import { openBrowser, startWeb } from "./web.ts";

const server = new McpServer(
  { name: "reel-editor", version: "0.1.0" },
  {
    instructions: [
      "Edits the user's talking-head videos on their own computer.",
      "Usual order: import_video, open_editor so they can watch, cut_silence, transcribe, show the user the transcript and fix wrong words with fix_captions, add_visuals on the points that deserve one, punch_in, preview_frame, render_video.",
      "The user sometimes speaks Yoruba mid-sentence and transcription is weak at it, so always check those lines with them before rendering.",
      "All times are seconds in the ORIGINAL clip, not the edited one. The original file is never changed.",
      "Good visuals react to what is being said: start one on the exact word it illustrates, use one roughly every 4 to 8 seconds, and vary the types. Only use facts, quotes and numbers the user said or gave you.",
      "The user can also edit on the timeline at any moment, so read the project again before changing something you saw earlier.",
      "Slow steps return a job id: call job_status until it is done.",
    ].join("\n"),
  },
);

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const project = z.string().describe("Project id from import_video or list_projects");
server.registerTool(
  "import_video",
  {
    description: "Start a project from a video file on this computer. The original is copied, never changed.",
    inputSchema: {
      file: z.string().describe("Full path to the clip, ~ allowed"),
      name: z.string().optional(),
      shape: z.enum(["vertical", "square", "horizontal"]).default("vertical").describe("Output shape. Footage is cropped to fill it."),
    },
  },
  async (input) => text(await report(await importVideo(input))),
);

server.registerTool(
  "cut_silence",
  {
    description: "Find the pauses and cut them. Adds to existing cuts. If words get clipped, undo and use more padding or a lower threshold.",
    inputSchema: {
      project,
      min_silence: z.number().min(0.15).max(5).default(0.45).describe("Shortest pause to cut, in seconds"),
      padding: z.number().min(0).max(1).default(0.1).describe("Seconds of air kept on each side of speech"),
      threshold_db: z.number().min(-80).max(-10).optional().describe("Quieter than this counts as silence. Leave out to set it from the clip."),
    },
  },
  async ({ project: id, min_silence, padding, threshold_db }) =>
    text(await report(await cutSilence(id, { minSilence: min_silence, padding, thresholdDb: threshold_db }))),
);

server.registerTool(
  "cut_range",
  {
    description: "Remove one part of the clip, such as a mistake or repeated take. Use word times from get_transcript.",
    inputSchema: { project, start: z.number().min(0), end: z.number().min(0) },
  },
  async ({ project: id, start, end }) => {
    if (end <= start) throw new Error("end must be after start");
    const p = await changePlan(id, (p) => {
      const clips = removeRange(p.clips, { start, end });
      if (outputFrames({ ...p, clips }) === outputFrames(p)) throw new Error("Nothing in the edit falls in that range, so nothing was cut.");
      if (!clips.length) throw new Error("That would remove the whole video.");
      return { ...p, clips };
    });
    return text(describe(p));
  },
);

server.registerTool(
  "restore_range",
  { description: "Bring back a part that was cut.", inputSchema: { project, start: z.number().min(0), end: z.number().min(0) } },
  async ({ project: id, start, end }) => {
    if (end <= start) throw new Error("end must be after start");
    return text(describe(await changePlan(id, (p) => ({ ...p, clips: restoreRange(p.clips, { start, end: Math.min(end, p.source.duration) }) }))));
  },
);

server.registerTool(
  "move_clip",
  {
    description: "Change the playing order. Clip numbers start at 0 and come from get_project.",
    inputSchema: { project, from: z.number().int().min(0), to: z.number().int().min(0) },
  },
  async ({ project: id, from, to }) => {
    const p = await changePlan(id, (p) => {
      const [clip] = p.clips.splice(from, 1);
      if (!clip) throw new Error(`There is no clip ${from}.`);
      p.clips.splice(to, 0, clip);
      return p;
    });
    return text(describe(p, true));
  },
);

server.registerTool(
  "get_project",
  { description: "Show a project's clips in playing order with their times in the original, plus its visuals, look and music.", inputSchema: { project }, annotations: { readOnlyHint: true } },
  async ({ project: id }) => text(describe(await loadPlan(id), true)),
);

server.registerTool(
  "transcribe",
  {
    description: "Turn speech into timed captions, offline on this computer. Replaces any earlier transcript, including fixes.",
    inputSchema: {
      project,
      language: z.string().default("en").describe("en, yo (Yoruba), or auto. Keep en for English with some Yoruba."),
      hint: z.string().optional().describe("Names and terms likely to be said, to help spelling. E.g. Mailvoidr, Laravel, Redis"),
    },
  },
  async ({ project: id, language, hint }) => text(await report(await transcribeProject(id, language, hint))),
);

server.registerTool(
  "get_transcript",
  { description: "Show the caption words with their numbers and times.", inputSchema: { project }, annotations: { readOnlyHint: true } },
  async ({ project: id }) => text(transcript(await loadPlan(id))),
);

server.registerTool(
  "fix_captions",
  {
    description: "Correct caption words by number. Timing is kept. Empty text hides that word from the captions.",
    inputSchema: {
      project,
      fixes: z.array(z.object({ word: z.number().int().min(0), text: z.string().max(200) })).min(1),
    },
  },
  async ({ project: id, fixes }) => {
    const p = await changePlan(id, (p) => {
      for (const f of fixes) {
        const w = p.words[f.word];
        if (!w) throw new Error(`There is no word ${f.word}; the last one is ${p.words.length - 1}.`);
        w.text = f.text.trim().normalize("NFC");
      }
      return p;
    });
    return text(fixes.map((f) => `${f.word}: ${p.words[f.word]!.text || "(hidden)"}`).join("\n"));
  },
);

server.registerTool(
  "style_captions",
  {
    description: "Change how captions look. Only what you pass is changed.",
    inputSchema: {
      project,
      enabled: z.boolean().optional(),
      wordsPerCaption: z.number().int().min(1).max(8).optional(),
      fontSize: z.number().min(24).max(220).optional(),
      color: hex.optional(),
      highlightColor: hex.optional().describe("Colour of the word being spoken"),
      uppercase: z.boolean().optional(),
      stretch: z.boolean().optional().describe("Stretch each word to match how long it takes to say"),
      positionPercent: z.number().min(5).max(95).optional().describe("0 is the top, 100 the bottom"),
    },
  },
  async ({ project: id, ...style }) => {
    const given = Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined));
    const p = await changePlan(id, (p) => ({ ...p, captions: { ...p.captions, ...given } }));
    return text(JSON.stringify(p.captions));
  },
);

const findWords = (p: Plan, from: number, to: number): Range => {
  const a = p.words[from];
  const b = p.words[to];
  if (!a || !b || to < from) throw new Error(`Words ${from} to ${to} don't exist. The last word is ${p.words.length - 1}.`);
  return { start: a.start, end: Math.max(b.end, a.start + 0.8) };
};
const VisualInput = z.object({
  from_word: z.number().int().min(0).describe("It appears on this word"),
  to_word: z.number().int().min(0).describe("It leaves after this word"),
  placement: Placement.default("share"),
  sound: SoundSchema.default("pop"),
  content: VisualContentSchema.describe("For an image, file is a path on this computer"),
});

server.registerTool(
  "add_visuals",
  { description: "Show things on screen in time with the words: headlines, numbers, quotes, code, lists and images.", inputSchema: { project, visuals: z.array(VisualInput).min(1).max(40) } },
  async ({ project: id, visuals }) => {
    await loadPlan(id);
    const contents: Visual["content"][] = [];
    for (const { content } of visuals) contents.push(content.type === "image" ? { ...content, file: await addFile(id, content.file, IMAGE_TYPES) } : content);
    const p = await changePlan(id, (p) => ({
      ...p,
      visuals: [...p.visuals, ...visuals.map((v, i) => ({ ...findWords(p, v.from_word, v.to_word), id: randomUUID().slice(0, 6), placement: v.placement, sound: v.sound, content: contents[i]! }))],
    }));
    return text(describe(p, true));
  },
);

server.registerTool(
  "change_visual",
  {
    description: "Change or remove one visual. Only what you pass is changed.",
    inputSchema: {
      project, id: z.string(), remove: z.boolean().optional(), from_word: z.number().int().min(0).optional(), to_word: z.number().int().min(0).optional(),
      placement: Placement.optional(), sound: SoundSchema.optional(), content: VisualContentSchema.optional().describe("For an image, keep the file name you were given"),
    },
  },
  async ({ project: pid, id, remove, from_word, to_word, ...change }) => {
    if ((from_word === undefined) !== (to_word === undefined)) throw new Error("Pass from_word and to_word together.");
    const p = await changePlan(pid, (p) => {
      if (!p.visuals.some((v) => v.id === id)) throw new Error(`There is no visual ${id}.`);
      if (remove) return { ...p, visuals: p.visuals.filter((v) => v.id !== id) };
      const when = from_word !== undefined && to_word !== undefined ? findWords(p, from_word, to_word) : {};
      const given = Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined));
      return { ...p, visuals: p.visuals.map((v) => (v.id === id ? { ...v, ...when, ...given } : v)) };
    });
    return text(describe(p, true));
  },
);

server.registerTool(
  "punch_in",
  {
    description: "Zoom clips in. Without a clip number, every other clip is zoomed, which hides jump cuts.",
    inputSchema: { project, zoom: z.number().min(1).max(2).default(1.12), clip: z.number().int().min(0).optional() },
  },
  async ({ project: id, zoom, clip }) => {
    const p = await changePlan(id, (p) => {
      if (clip !== undefined && !p.clips[clip]) throw new Error(`There is no clip ${clip}.`);
      return { ...p, clips: clip === undefined ? alternateZoom(p.clips, zoom) : p.clips.map((c, i) => (i === clip ? { ...c, zoom } : c)) };
    });
    return text(describe(p, true));
  },
);

server.registerTool(
  "set_look",
  { description: "Colours of the visuals and the backdrop behind the speaker's card.", inputSchema: { project, background: hex.optional(), ink: hex.optional(), accent: hex.optional() } },
  async ({ project: id, ...look }) => {
    const given = Object.fromEntries(Object.entries(look).filter(([, v]) => v !== undefined));
    return text(JSON.stringify((await changePlan(id, (p) => ({ ...p, look: { ...p.look, ...given } }))).look));
  },
);

server.registerTool(
  "set_music",
  {
    description: "Play a song from this computer quietly under the whole video, or remove it. It repeats if it's short.",
    inputSchema: { project, file: z.string().optional().describe("Path to the song. Leave out to only change the volume."), volume: z.number().min(0).max(1).optional().describe("0.1 to 0.2 suits speech"), remove: z.boolean().optional() },
  },
  async ({ project: id, file, volume, remove }) => {
    await loadPlan(id);
    const added = file && !remove ? { file: await addFile(id, file, AUDIO_TYPES), name: path.parse(file).name } : undefined;
    const p = await changePlan(id, (p) => {
      const music = added ?? p.music;
      if (!remove && !music) throw new Error("Pass a file first.");
      return { ...p, music: remove || !music ? null : { ...music, volume: volume ?? p.music?.volume ?? 0.14 } };
    });
    return text(p.music ? `${p.music.name} at ${Math.round(p.music.volume * 100)}%` : "No music.");
  },
);

server.registerTool(
  "preview_frame",
  {
    description: "See one finished frame, to check framing and captions before rendering.",
    inputSchema: { project, at: z.number().min(0).describe("Seconds in the EDITED video") },
  },
  async ({ project: id, at }) => {
    const plan = await loadPlan(id);
    const out = path.join(projectDir(id), "preview.jpg");
    const frame = Math.min(outputFrames(plan) - 1, Math.round(at * plan.fps));
    const job = enqueue(`Preview of ${id}`, async () => (await renderFrame(plan, frame, out), "ready"));
    const status = await report(job, 45_000);
    if (job.status !== "done") return text(status);
    return { content: [{ type: "image" as const, data: (await readFile(out)).toString("base64"), mimeType: "image/jpeg" }] };
  },
);

server.registerTool(
  "render_video",
  { description: "Make the finished MP4. Each render is a new file.", inputSchema: { project } },
  async ({ project: id }) => text(await report(await renderProject(id))),
);

server.registerTool(
  "job_status",
  { description: "Check a slow step. Waits up to 25 seconds for it to finish.", inputSchema: { job: z.string() }, annotations: { readOnlyHint: true } },
  async ({ job }) => text(await report(getJob(job))),
);
server.registerTool(
  "undo",
  { description: "Take back the last change to a project. Can be repeated.", inputSchema: { project } },
  async ({ project: id }) => text(describe(await undo(id))),
);
server.registerTool(
  "list_projects",
  { description: "List all video projects, newest first.", annotations: { readOnlyHint: true } },
  async () => text((await listPlans()).map((p) => describe(p)).join("\n") || "No projects yet. Use import_video."),
);

const web = await startWeb();
server.registerTool(
  "open_editor",
  { description: "Open the timeline in the user's browser, where they can watch the edit and drag things themselves.", inputSchema: { project: project.optional() } },
  async ({ project: id }) => {
    if (id) await loadPlan(id);
    const url = id ? `${web}/#${id}` : web;
    openBrowser(url);
    return text(`Timeline opened at ${url}. It updates live as you edit.`);
  },
);

await server.connect(new StdioServerTransport());

// The timeline would otherwise keep this process alive after Claude quits.
process.stdin.on("close", () => process.exit(0));
process.stdin.on("end", () => process.exit(0));

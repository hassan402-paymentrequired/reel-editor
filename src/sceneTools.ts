// MCP tools for scenes.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { describe, findWords } from "./actions.ts";
import { enqueue, report } from "./jobs.ts";
import { visualsOnTimeline, type Plan } from "./plan.ts";
import { renderSheet } from "./render.ts";
import type { Layer } from "./scene.ts";
import { applyChange, build, checked, LayerChange, newId, NewLayer, withFile } from "./sceneEdit.ts";
import { LAYERS } from "./sceneSchema.ts";
import { Placement, SoundSchema } from "./schema.ts";
import { changePlan, loadPlan, projectDir } from "./store.ts";

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const project = z.string().describe("Project id");
const visual = z.string().describe("The scene's visual id, from add_scene or get_project");

function sceneIn(p: Plan, id: string) {
  const found = p.visuals.find((v) => v.id === id);
  if (!found) throw new Error(`There is no visual ${id}.`);
  if (found.content.type !== "scene") throw new Error(`Visual ${id} is a ${found.content.type}, not a scene. Use change_visual.`);
  return { visual: found, scene: found.content };
}

export function registerSceneTools(server: McpServer) {
  server.registerTool(
    "add_scene",
    {
      description: "Draw an animated graphic from layers, in time with the words. The first layer is at the back. Check it with preview_scene.",
      inputSchema: {
        project, from_word: z.number().int().min(0), to_word: z.number().int().min(0), title: z.string().min(1).max(80),
        placement: Placement.default("share"), sound: SoundSchema.default("whoosh"), layers: z.array(NewLayer).min(1).max(LAYERS),
      },
    },
    async ({ project: id, from_word, to_word, title, placement, sound, layers }) => {
      findWords(await loadPlan(id), from_word, to_word);
      const shapes: Layer["shape"][] = [];
      for (const l of layers) shapes.push((await withFile(id, l.shape))!);
      const sceneId = newId();
      const p = await changePlan(id, (p) => {
        const when = findWords(p, from_word, to_word);
        return { ...p, visuals: [...p.visuals, { ...when, id: sceneId, placement, sound, content: { type: "scene", title, layers: checked(layers.map((l, i) => build(p, when.start, l, shapes[i]!))) } }] };
      });
      return text(`Added scene ${sceneId}. Check it with preview_scene.\n${describe(p, true)}`);
    },
  );

  server.registerTool(
    "get_scene",
    { description: "Show every layer of a scene in full.", inputSchema: { project, visual }, annotations: { readOnlyHint: true } },
    async ({ project: id, visual: v }) => text(JSON.stringify(sceneIn(await loadPlan(id), v).scene, null, 1)),
  );

  server.registerTool(
    "change_layer",
    {
      description: "Change, add, remove or reorder one layer of a scene. Only what you pass is changed.",
      inputSchema: {
        project, visual, layer: z.string().optional().describe("Layer id. Leave out when adding"), change: LayerChange.optional(), add: NewLayer.optional(),
        remove: z.boolean().optional(), move_to: z.number().int().min(0).optional().describe("New position in the stack. 0 is the back"),
      },
    },
    async ({ project: id, visual: v, layer, change, add, remove, move_to }) => {
      if (!add && !layer) throw new Error("Pass a layer id, or add a new layer.");
      sceneIn(await loadPlan(id), v);
      const shape = await withFile(id, (add ?? change)?.shape);
      const p = await changePlan(id, (p) => {
        const { visual: found, scene } = sceneIn(p, v);
        let layers = [...scene.layers];
        let target = layer;
        if (add) {
          const made = build(p, found.start, add, shape!);
          layers.push(made);
          target = made.id;
        }
        const at = layers.findIndex((l) => l.id === target);
        if (at < 0) throw new Error(`There is no layer ${target} in this scene.`);
        if (remove) layers.splice(at, 1);
        else if (!add && change) layers[at] = applyChange(p, found.start, layers[at]!, { ...change, shape });
        if (move_to !== undefined && !remove) layers.splice(move_to, 0, ...layers.splice(at, 1));
        layers = checked(layers);
        return { ...p, visuals: p.visuals.map((x) => (x.id === v ? { ...x, content: { ...scene, layers } } : x)) };
      });
      return text(JSON.stringify(sceneIn(p, v).scene.layers.map((l) => ({ id: l.id, name: l.name, from: l.from, to: l.to }))));
    },
  );

  server.registerTool(
    "preview_scene",
    { description: "See 6 frames spread across a scene in one picture, in reading order, to check its movement and layout.", inputSchema: { project, visual }, annotations: { readOnlyHint: true } },
    async ({ project: id, visual: v }) => {
      const plan = await loadPlan(id);
      sceneIn(plan, v);
      const shown = visualsOnTimeline(plan).find((x) => x.visual.id === v);
      if (!shown) throw new Error("This scene is hidden, because the words it goes with were cut.");
      const long = shown.to - shown.from;
      const frames = [0.05, 0.18, 0.35, 0.55, 0.75, 0.9].map((f) => shown.from + Math.floor(f * long));
      const out = path.join(projectDir(id), "scene.jpg");
      const job = enqueue(`Preview of ${id}`, async () => (await renderSheet(plan, frames, projectDir(id), out), "ready"));
      const status = await report(job, 45_000);
      if (job.status !== "done") return text(status);
      const times = frames.map((f) => `${((f - shown.from) / plan.fps).toFixed(1)}s`).join(", ");
      return { content: [{ type: "text" as const, text: `Seconds into the scene: ${times}` }, { type: "image" as const, data: (await readFile(out)).toString("base64"), mimeType: "image/jpeg" }] };
    },
  );
}

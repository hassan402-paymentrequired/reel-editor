// Turning what Claude asks for into scene layers.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { addFile } from "./actions.ts";
import { IMAGE_TYPES } from "./files.ts";
import { addMove, MOVES } from "./moves.ts";
import type { Plan } from "./plan.ts";
import { layerDefaults, type Layer } from "./scene.ts";
import { layerFields, LayersSchema } from "./sceneSchema.ts";

export const newId = () => randomUUID().slice(0, 6);

const { name, shape, ...rest } = layerFields;
const extras = {
  on_word: z.number().int().min(0).optional().describe("Arrive exactly when this word is said, and stay on it after cuts. Use instead of from."),
  enter: z.enum(MOVES).optional().describe("Ready-made arrival. draw is for paths, type is for text"),
  exit: z.enum(MOVES).optional().describe("Ready-made departure. Needs to"),
};
export const NewLayer = z.object({ name, shape: shape.describe("For an image, file is a path on this computer"), ...z.object(rest).partial().shape, ...extras });
export const LayerChange = z.object({ name, shape, ...rest }).partial().extend(extras);
type Extras = { on_word?: number; enter?: (typeof MOVES)[number]; exit?: (typeof MOVES)[number] };
type Change = z.infer<typeof LayerChange>;

/** Put the shorthand onto a layer: which word it lands on, and how it arrives and leaves. */
function finish(p: Plan, sceneStart: number, layer: Layer, { on_word, enter, exit }: Extras): Layer {
  let out = layer;
  if (on_word !== undefined) {
    const word = p.words[on_word];
    if (!word) throw new Error(`There is no word ${on_word}; the last one is ${p.words.length - 1}.`);
    out = { ...out, pin: word.start, from: Math.max(0, word.start - sceneStart) };
  }
  if (enter) out = addMove(out, enter, "enter");
  return exit ? addMove(out, exit, "exit") : out;
}

export async function withFile(id: string, shape: Layer["shape"] | undefined) {
  return shape?.type === "image" && /[/~]/.test(shape.file) ? { ...shape, file: await addFile(id, shape.file, IMAGE_TYPES) } : shape;
}

const defined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
export const build = (p: Plan, start: number, { on_word, enter, exit, ...fields }: z.infer<typeof NewLayer>, file: Layer["shape"]): Layer =>
  finish(p, start, { ...layerDefaults, ...defined(fields), name: fields.name, shape: file, id: newId() }, { on_word, enter, exit });

export function checked(layers: Layer[]): Layer[] {
  const result = LayersSchema.safeParse(layers);
  if (!result.success) throw new Error(result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n"));
  return result.data;
}

export function applyChange(p: Plan, start: number, layer: Layer, { on_word, enter, exit, ...change }: Change): Layer {
  const moved = { ...layer, ...defined(change) } as Layer;
  // Giving a new start time lets go of the word it was on.
  if (change.from !== undefined && on_word === undefined) moved.pin = null;
  return finish(p, start, moved, { on_word, enter, exit });
}

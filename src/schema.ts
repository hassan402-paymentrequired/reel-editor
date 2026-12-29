// The shape of edits accepted from the timeline and from Claude.
import { z } from "zod";
import { SOUNDS } from "./plan.ts";
import { LayersSchema } from "./sceneSchema.ts";

export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #FFC931");
const line = z.string().max(300);

const cards = [
  z.object({ type: z.literal("headline"), text: line }).describe("A few big words"),
  z.object({ type: z.literal("number"), value: line.describe("Such as 10,000 or 43%. The number counts up."), label: line }),
  z.object({
    type: z.literal("quote"), author: line, source: line.describe("Where it is from, such as GitHub or X"), text: z.string().max(700),
    highlight: line.describe("Exact words inside text to mark, or empty"),
  }).describe("A real comment, post or passage. Never invent one."),
  z.object({ type: z.literal("code"), title: line, code: z.string().max(1500), highlightLines: z.array(z.number().int().min(1)).describe("Line numbers from 1") }),
  z.object({ type: z.literal("list"), title: line, items: z.array(line).max(6) }).describe("Points that appear one by one"),
  z.object({ type: z.literal("image"), file: line, caption: line }),
] as const;
/** The ready-made visuals. Scenes have their own tools. */
export const CardContentSchema = z.discriminatedUnion("type", cards);
export const VisualContentSchema = z.discriminatedUnion("type", [...cards, z.object({ type: z.literal("scene"), title: line, layers: LayersSchema })]);
export const Placement = z.enum(["share", "over", "full"]).describe("share: the speaker shrinks into a card and this gets the rest of the frame. over: floats on the video. full: covers the whole frame, the speaker is only heard.");
export const SoundSchema = z.enum(SOUNDS);

export const VisualSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{1,12}$/), start: z.number().min(0), end: z.number(), placement: Placement, sound: SoundSchema, content: VisualContentSchema,
}).refine((v) => v.end > v.start, "A visual must end after it starts");

export const PatchSchema = z.object({
  version: z.number().int(),
  name: z.string().trim().min(1).max(80).optional(),
  clips: z.array(z.object({ start: z.number().min(0), end: z.number(), zoom: z.number().min(1).max(2).optional() })).min(1).optional(),
  words: z.array(z.object({ text: z.string().max(200), start: z.number().min(0), end: z.number() })).optional(),
  captions: z.object({
    enabled: z.boolean(), wordsPerCaption: z.number().int().min(1).max(8), fontSize: z.number().min(24).max(220), color: hex, highlightColor: hex,
    uppercase: z.boolean(), positionPercent: z.number().min(5).max(95), stretch: z.boolean(),
  }).partial().optional(),
  visuals: z.array(VisualSchema).max(200).optional(),
  look: z.object({ background: hex, ink: hex, accent: hex }).partial().optional(),
  music: z.object({ file: z.string().regex(/^[a-z0-9-]+\.[a-z0-9]+$/), name: z.string().max(200), volume: z.number().min(0).max(1) }).nullable().optional(),
});

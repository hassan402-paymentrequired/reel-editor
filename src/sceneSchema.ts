// The shape of scenes accepted from the timeline and from Claude.
import { z } from "zod";
import { EASES, type Animated } from "./animate.ts";
import { ICONS, type Paint } from "./scene.ts";

const KEYS = 60;
export const LAYERS = 60;
const line = z.string().max(300);

const KeySchema = z.object({
  at: z.number().min(-60).max(600).describe("Seconds since the scene appeared"), value: z.number().min(-10_000).max(10_000), ease: z.enum(EASES).describe("How it travels to the next key"),
  pin: z.number().min(0).optional().describe("Seconds in the original clip, such as a word's start. Keeps the key on that word through cuts."),
});
const animated = (min: number, max: number): z.ZodType<Animated> =>
  z.union([
    z.number().min(min).max(max),
    z.array(KeySchema).min(1).max(KEYS).refine((k) => k.every((x, i) => !i || x.at >= k[i - 1]!.at), "Keys must be in time order").refine((k) => k.every((x) => x.value >= min && x.value <= max), `Values must be from ${min} to ${max}`),
  ]);
const paint = z.string().regex(/^(background|ink|accent|#[0-9a-fA-F]{6})$/, "Use background, ink, accent or a colour like #FFC931") as unknown as z.ZodType<Paint>;
const size = z.number().min(1).max(3000);
const outline = { stroke: paint.nullable(), strokeWidth: z.number().min(0).max(200) };

export const ShapeSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"), text: z.string().max(400), size: z.number().min(8).max(600), weight: z.union([z.literal(500), z.literal(800)]), font: z.enum(["wide", "plain"]).describe("wide is the display face for titles"),
    stretch: animated(50, 150).describe("Letter width, wide font only. 100 is normal"), reveal: animated(0, 1).describe("How much of the text is typed out"), align: z.enum(["left", "center", "right"]), color: paint,
  }),
  z.object({ type: z.literal("box"), width: size, height: size, radius: z.number().min(0).max(1500), fill: paint.nullable(), ...outline }),
  z.object({ type: z.literal("ellipse"), width: size, height: size, fill: paint.nullable(), ...outline }),
  z.object({
    type: z.literal("path"), d: z.string().max(4000).regex(/^[\d\sMmLlHhVvCcSsQqTtAaZz.,eE+-]*$/, "Use SVG path commands only"), viewBox: z.tuple([size, size]), width: size, fill: paint.nullable(),
    draw: animated(0, 1).describe("How much of the line is drawn"), ...outline,
  }).describe("A line, arrow or custom shape"),
  z.object({ type: z.literal("icon"), name: z.enum(ICONS), size, color: paint, strokeWidth: z.number().min(0.5).max(4) }),
  z.object({ type: z.literal("image"), file: line, width: size, radius: z.number().min(0).max(1500) }),
]);

export const layerFields = {
  name: z.string().min(1).max(60).describe("Plain name, such as Server or Arrow to phone 1"),
  hidden: z.boolean(), locked: z.boolean(),
  from: z.number().min(-60).max(600).describe("Seconds since the scene appeared"),
  to: z.number().max(600).nullable().describe("null means until the scene leaves"),
  x: animated(-200, 300).describe("Centre, percent of the scene's width"), y: animated(-200, 300).describe("Centre, percent of the scene's height"),
  scale: animated(0, 20), rotation: animated(-3600, 3600), opacity: animated(0, 1), shape: ShapeSchema,
};
export const LayerSchema = z.object({ id: z.string().regex(/^[a-z0-9]{1,12}$/), ...layerFields, pin: z.number().min(0).nullable() })
  .refine((l) => l.to === null || l.to > l.from, "A layer must end after it starts");
export const LayersSchema = z.array(LayerSchema).max(LAYERS).refine((all) => new Set(all.map((l) => l.id)).size === all.length, "Two layers have the same id");

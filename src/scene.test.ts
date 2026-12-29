import assert from "node:assert/strict";
import { test } from "node:test";
import { eased, EASES, valueAt, type Key } from "./animate.ts";
import { addMove } from "./moves.ts";
import { layerDefaults, resolveLayers, type Layer } from "./scene.ts";
import { LayerSchema } from "./sceneSchema.ts";

const key = (at: number, value: number, ease: Key["ease"] = "linear", pin?: number): Key => ({ at, value, ease, ...(pin === undefined ? {} : { pin }) });
const layer = (change: Partial<Layer> = {}): Layer => ({ ...layerDefaults, id: "a", name: "A", shape: { type: "box", width: 10, height: 10, radius: 0, fill: "ink", stroke: null, strokeWidth: 0 }, ...change });
const plan = { fps: 30, source: { file: "", original: "", duration: 10, width: 1080, height: 1920 }, clips: [{ start: 0, end: 10 }] };

test("a value holds before its first key and after its last, and moves in between", () => {
  const keys = [key(1, 10), key(3, 20)];
  assert.deepEqual([0, 1, 2, 3, 9].map((t) => valueAt(keys, t)), [10, 10, 15, 20, 20]);
  assert.equal(valueAt(7, 100), 7);
});
test("hold waits, and two keys at one time jump", () => {
  assert.deepEqual([0, 0.99, 1].map((t) => valueAt([key(0, 1, "hold"), key(1, 5)], t)), [1, 1, 5]);
  assert.deepEqual([0.5, 1, 1.5].map((t) => valueAt([key(0, 0), key(1, 10), key(1, 50), key(2, 50)], t)), [5, 50, 50]);
});
test("every ease starts at 0 and lands exactly on 1", () => {
  for (const e of EASES) assert.deepEqual([eased(e, 0), eased(e, 1)], [0, 1]);
  assert.ok(Math.abs(eased("spring", 0.999) - 1) < 0.002);
});
test("a pinned layer stays on its word when a pause before it is cut", () => {
  const l = layer({ from: 0.5, pin: 6, opacity: [key(0.5, 0), key(1, 1)] });
  const [before] = resolveLayers([l], plan, 120, 240);
  assert.deepEqual([before!.from, before!.opacity], [2, [key(2, 0), key(2.5, 1)]]);
  const [after] = resolveLayers([l], { ...plan, clips: [{ start: 0, end: 4.5 }, { start: 5.5, end: 10 }] }, 120, 210);
  assert.equal(after!.from, 1);
  const [cut] = resolveLayers([l], { ...plan, clips: [{ start: 0, end: 5.5 }, { start: 7, end: 10 }] }, 120, 200);
  assert.equal(cut!.from, 0.5);
});
test("a pinned key moves alone and keys stay in order", () => {
  const [r] = resolveLayers([layer({ x: [key(0, 0), key(1, 5, "linear", 8), key(2, 9)] })], plan, 120, 270);
  assert.deepEqual((r!.x as Key[]).map((k) => [k.at, k.value]), [[0, 0], [2, 9], [4, 5]]);
});
test("moves write ordinary keys that end where the layer rests", () => {
  const popped = addMove(layer({ from: 1, scale: 2 }), "pop", "enter");
  assert.deepEqual([valueAt(popped.scale, 1), valueAt(popped.scale, 3), valueAt(popped.opacity, 1), valueAt(popped.opacity, 3)], [0.8, 2, 0, 1]);
  const both = addMove(addMove(layer({ to: 4 }), "slide-up", "enter"), "slide-up", "exit");
  assert.deepEqual([valueAt(both.y, 0), valueAt(both.y, 2), valueAt(both.y, 4), valueAt(both.opacity, 2)], [62, 50, 38, 1]);
  assert.ok(LayerSchema.safeParse(both).success);
  assert.throws(() => addMove(layer(), "draw", "enter"), /only works on a path/);
  assert.throws(() => addMove(layer(), "fade", "exit"), /end time/);
});
test("unsafe or unordered layers are refused", () => {
  assert.ok(!LayerSchema.safeParse(layer({ x: [key(2, 0), key(1, 0)] })).success);
  assert.ok(!LayerSchema.safeParse({ ...layer(), shape: { type: "icon", name: "nope", size: 9, color: "ink", strokeWidth: 2 } }).success);
  assert.ok(!LayerSchema.safeParse({ ...layer(), shape: { type: "path", d: "url(javascript:1)", viewBox: [1, 1], width: 1, fill: null, stroke: "ink", strokeWidth: 1, draw: 1 } }).success);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { captionPages, defaultCaptions, outputFrames, removeRange, restoreRange, segments, visualsOnTimeline, wordsOnTimeline, type Visual } from "./plan.ts";
import { autoThreshold, findPauses, isSteadyNoise } from "./pauses.ts";
import { loopedShare, parseWhisper } from "./speech.ts";

const base = {
  fps: 30,
  source: { file: "", original: "", duration: 10, width: 1080, height: 1920 },
  clips: [{ start: 0, end: 2 }, { start: 4, end: 10 }],
  captions: defaultCaptions,
};
const at = (words: ReturnType<typeof wordsOnTimeline>) => words.map((w) => [w.text, w.from, w.to]);

test("removing the middle of a clip splits it", () => {
  assert.deepEqual(removeRange([{ start: 0, end: 10 }], { start: 2, end: 4 }), base.clips);
});
test("restoring a cut joins the clip before it, without doubling footage", () => {
  assert.deepEqual(restoreRange(base.clips, { start: 1, end: 3 }), [{ start: 0, end: 3 }, { start: 4, end: 10 }]);
});
test("clips sit back to back", () => {
  assert.deepEqual(segments(base).map((s) => [s.sourceFrom, s.frames, s.outFrom]), [[0, 60, 0], [120, 180, 60]]);
  assert.equal(outputFrames(base), 240);
});
test("words after a cut move earlier, and cut words vanish", () => {
  const words = [{ text: "one", start: 1, end: 1.5 }, { text: "gone", start: 2.5, end: 3 }, { text: "two", start: 5, end: 5.5 }];
  assert.deepEqual(at(wordsOnTimeline({ ...base, words })), [["one", 30, 45], ["two", 90, 105]]);
});
test("words follow a clip that was moved", () => {
  const words = [{ text: "one", start: 1, end: 1.5 }, { text: "two", start: 5, end: 5.5 }];
  assert.deepEqual(at(wordsOnTimeline({ ...base, clips: [...base.clips].reverse(), words })), [["two", 30, 45], ["one", 210, 225]]);
});
test("splitting through a word shows it once", () => {
  const words = [{ text: "word", start: 1, end: 2 }];
  const clips = [{ start: 0, end: 1.5 }, { start: 1.5, end: 10 }];
  assert.deepEqual(at(wordsOnTimeline({ ...base, clips, words })), [["word", 30, 60]]);
});
test("caption pages never overlap", () => {
  const words = Array.from({ length: 20 }, (_, i) => ({ text: `w${i}`, start: i * 0.4, end: i * 0.4 + 0.4 }));
  const pages = captionPages({ ...base, words });
  pages.forEach((p, i) => i && assert.ok(p.from >= pages[i - 1]!.to));
});
test("pauses are found over background noise, through a click, and up to the end", () => {
  const talk = Array(50).fill(0.5);
  const noise = Array(50).fill(0.05);
  noise[20] = 0.6;
  const peaks = [...talk, ...noise, ...talk, ...Array(50).fill(0.05)];
  assert.deepEqual(findPauses(peaks, 4, autoThreshold(peaks), 0.45), [{ start: 1, end: 2 }, { start: 3, end: 4 }]);
});
test("whisper noise notes are dropped and loose punctuation is joined", () => {
  const seg = (text: string, from: number, to: number) => ({ text, offsets: { from, to } });
  assert.deepEqual(parseWhisper({ transcription: [seg("", 0, 0), seg(" [Music]", 0, 100), seg(" Hello", 100, 500), seg(",", 500, 520)] }), [{ text: "Hello,", start: 0.1, end: 0.52 }]);
});

test("a visual carries on across a cut, and hides when its words are gone", () => {
  const visual = (start: number, end: number): Visual => ({ id: "a", start, end, placement: "over", sound: "none", content: { type: "headline", text: "" } });
  const spans = (v: Visual) => visualsOnTimeline({ ...base, visuals: [v] }).map((x) => [x.from, x.to]);
  assert.deepEqual(spans(visual(1, 5)), [[30, 90]]);
  assert.deepEqual(spans(visual(2.2, 3.8)), []);
});

test("constant noise is told apart from speech and from silence", () => {
  assert.equal(isSteadyNoise(Array.from({ length: 500 }, (_, i) => 0.24 + (i % 5) * 0.008)), true);
  assert.equal(isSteadyNoise(Array.from({ length: 500 }, (_, i) => (i % 50 < 35 ? 0.4 : 0.03))), false);
  assert.equal(isSteadyNoise(Array(500).fill(0.001)), false);
});

test("a transcript stuck on one phrase is noticed, and normal repetition is not", () => {
  const say = (text: string) => text.split(" ").map((t, i) => ({ text: t, start: i, end: i + 1 }));
  assert.ok(loopedShare(say(`So here we go. ${"And now it's going to be. ".repeat(12).trim()}`)) > 0.5);
  assert.equal(loopedShare(say("No no no. I said it once, I said it twice, and then the server went down for an hour.")), 0);
});

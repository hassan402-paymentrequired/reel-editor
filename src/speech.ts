// Turning speech into timed words, offline.
import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { run } from "./media.ts";
import { isSteadyNoise, NOISE_WARNING, readPeaks } from "./pauses.ts";
import type { Word } from "./plan.ts";
import { MODELS } from "./store.ts";

export const MODEL_FILE = process.env.WHISPER_MODEL ?? path.join(MODELS, "ggml-large-v3-turbo-q5_0.bin");

type WhisperJson = { transcription: { text: string; offsets: { from: number; to: number } }[] };
export function parseWhisper(json: WhisperJson): Word[] {
  const words: Word[] = [];
  for (const { text, offsets } of json.transcription) {
    const clean = text.trim();
    // Skip notes like [Music] or (laughs).
    if (!clean || /^[[(].*[\])]$/.test(clean)) continue;
    const prev = words[words.length - 1];
    // Loose punctuation belongs to the word before it.
    if (prev && /^[\p{P}]+$/u.test(clean)) {
      prev.text += clean;
      prev.end = offsets.to / 1000;
    } else words.push({ text: clean, start: offsets.from / 1000, end: offsets.to / 1000 });
  }
  return words;
}

/** How much of a transcript is one phrase over and over, from 0 to 1. Speech recognition does this when it can't hear words. */
export function loopedShare(words: Word[]): number {
  const said = words.map((w) => w.text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}']/gu, ""));
  let looped = 0;
  for (let i = 0; i < said.length; ) {
    let longest = 0;
    for (let size = 3; size <= 14 && i + size * 4 <= said.length; size++) {
      let end = i + size;
      while (end < said.length && said[end] === said[end - size]) end++;
      if (end - i >= size * 4) longest = Math.max(longest, end - i);
    }
    looped += longest;
    i += longest || 1;
  }
  return said.length ? looped / said.length : 0;
}

export async function transcribe(file: string, dir: string, language: string, hint: string | undefined, progress: (f: number) => void): Promise<Word[]> {
  if (!existsSync(MODEL_FILE)) throw new Error(`The speech model is missing. Run "npm run setup" in the reel-editor folder.`);
  if (isSteadyNoise(await readPeaks(dir))) throw new Error(NOISE_WARNING);
  const wav = path.join(dir, "speech.wav");
  const out = path.join(dir, "speech");
  await run("ffmpeg", ["-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav]);
  try {
    await run(
      "whisper-cli",
      ["-m", MODEL_FILE, "-f", wav, "-l", language, "-mc", "0", "-ml", "1", "-sow", "-oj", "-of", out, "-pp", ...(hint ? ["--prompt", hint] : [])],
      (text) => {
        const p = /progress\s*=\s*(\d+)%/.exec(text);
        if (p) progress(Number(p[1]) / 100);
      },
    );
    const words = parseWhisper(JSON.parse(await readFile(`${out}.json`, "utf8")) as WhisperJson);
    if (loopedShare(words) > 0.5) throw new Error("The words couldn't be made out: the result was one phrase repeated. Nothing was changed. Try a clearer recording or another language.");
    return words;
  } finally {
    await rm(wav, { force: true });
    await rm(`${out}.json`, { force: true });
  }
}

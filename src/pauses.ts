// Finding the pauses in a clip from how loud it is.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PEAKS_PER_SECOND } from "./media.ts";
import type { Range } from "./plan.ts";

const toDb = (peak: number) => 20 * Math.log10(Math.max(peak, 0.001));

const levels = (peaks: number[]) => {
  const sorted = [...peaks].sort((a, b) => a - b);
  return (q: number) => toDb(sorted[Math.floor(q * (sorted.length - 1))] ?? 0);
};

/** Speech rises and falls. Sound that stays at one level is a hum, hiss or broken microphone covering everything. */
export function isSteadyNoise(peaks: number[]): boolean {
  const at = levels(peaks);
  return at(0.9) > -40 && at(0.95) - at(0.05) < 5;
}

export const NOISE_WARNING = "The sound in this clip is one constant noise, so speech can't be heard over it. Check the microphone and record it again.";

export async function readPeaks(dir: string): Promise<number[]> {
  return JSON.parse(await readFile(path.join(dir, "peaks.json"), "utf8")) as number[];
}

/** Set the cut-off between this clip's own background noise and its speech, so noisy rooms work too. */
export function autoThreshold(peaks: number[]): number {
  const at = levels(peaks);
  const noise = at(0.1);
  return Math.round(noise + 0.35 * (at(0.9) - noise));
}

export function findPauses(peaks: number[], duration: number, thresholdDb: number, minSilence: number): Range[] {
  const pauses: Range[] = [];
  let start: number | undefined;
  for (let i = 0; i <= peaks.length; i++) {
    const quiet = i < peaks.length && toDb(peaks[i]!) < thresholdDb;
    if (quiet) start ??= i;
    // A single loud blip, like a click, doesn't end a pause.
    else if (start !== undefined && !(i + 1 < peaks.length && toDb(peaks[i + 1]!) < thresholdDb)) {
      const end = i === peaks.length ? duration : i / PEAKS_PER_SECOND;
      pauses.push({ start: start / PEAKS_PER_SECOND, end });
      start = undefined;
    }
  }
  return pauses.filter((p) => p.end - p.start >= minSilence);
}

export async function findSilences(dir: string, duration: number, opts: { thresholdDb?: number; minSilence: number; padding: number }) {
  const peaks = await readPeaks(dir);
  const threshold = opts.thresholdDb ?? autoThreshold(peaks);
  const cuts = findPauses(peaks, duration, threshold, opts.minSilence)
    // Leave a little air around speech, but none is needed at the very start or end of the clip.
    .map((s) => ({
      start: s.start <= 0.01 ? 0 : s.start + opts.padding,
      end: s.end >= duration - 0.05 ? duration : s.end - opts.padding,
    }))
    .filter((s) => s.end - s.start > 0.08);
  return { cuts, threshold };
}

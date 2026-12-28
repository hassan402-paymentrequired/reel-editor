import { segments, wordsOnTimeline, type Plan } from "@engine/plan";
import { wordWidths } from "@engine/pace";
import { useMemo } from "react";

export type ScriptWord = { index: number; text: string; width: number; cut: boolean; from: number; to: number; jump: boolean; visuals: string[] };
export type Paragraph = { from: number; words: ScriptWord[] };

/** The words in playing order, with cut words kept in place so they can be brought back. */
export function useScript(plan: Plan): Paragraph[] {
  return useMemo(() => {
    const widths = wordWidths(plan.words);
    const kept = wordsOnTimeline({ ...plan, words: plan.words.map((w) => ({ ...w, text: w.text || "…" })) });
    const present = new Set(kept.map((w) => w.index));
    const clips = segments(plan);
    const make = (index: number, cut: boolean, from: number, to: number, jump: boolean): ScriptWord => {
      const w = plan.words[index];
      const middle = (w.start + w.end) / 2;
      return { index, text: w.text, width: widths[index], cut, from, to, jump, visuals: plan.visuals.filter((v) => v.start <= middle && v.end >= middle).map((v) => v.id) };
    };

    const line: ScriptWord[] = [];
    const cutAfter = (index: number, frame: number) => {
      for (let i = index + 1; i < plan.words.length && !present.has(i); i++) line.push(make(i, true, frame, frame, false));
    };
    cutAfter(-1, 0);
    const done = new Set<number>();
    kept.forEach((w, i) => {
      const before = kept[i - 1];
      const joined = before && before.clip !== w.clip && clips[before.clip].sourceFrom + clips[before.clip].frames !== clips[w.clip].sourceFrom;
      line.push(make(w.index, false, w.from, w.to, !!joined));
      if (!done.has(w.index)) cutAfter(w.index, w.to);
      done.add(w.index);
    });

    const paragraphs: Paragraph[] = [];
    line.forEach((w, i) => {
      const before = line[i - 1];
      const gap = before ? plan.words[w.index].start - plan.words[before.index].end : 0;
      const last = paragraphs.at(-1);
      if (!last || gap < 0 || gap > 1.2 || (/[.!?]$/.test(before.text) && last.words.length > 5)) paragraphs.push({ from: w.from, words: [w] });
      else last.words.push(w);
    });
    return paragraphs;
  }, [plan]);
}

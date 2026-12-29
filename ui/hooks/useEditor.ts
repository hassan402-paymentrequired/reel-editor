import { alternateZoom, MIN_CLIP, removeRange, restoreRange, segments, wordsOnTimeline, type Range, type Visual, type VisualContent } from "@engine/plan";
import { createContext, useContext, useState } from "react";
import { toast } from "@/components/custom/blocks/sonner-store";
import { isOpen, useJobs } from "@/hooks/useJobs";
import { usePlayback } from "@/hooks/usePlayback";
import { useProject } from "@/hooks/useProject";
import { starterScene } from "@/lib/starterScene";
import { editorService } from "@/services/editor";

export type Selection = { type: "words"; words: number[] } | { type: "clip"; index: number } | { type: "visual"; id: string };
export type Panel = "captions" | "colours" | "music" | "words";
export type Editor = ReturnType<typeof useEditor>;

export const EditorContext = createContext<Editor | null>(null);
export const useEditorContext = () => {
  const editor = useContext(EditorContext);
  if (!editor || !editor.plan) throw new Error("Used outside an open project");
  return { ...editor, plan: editor.plan };
};

const STARTERS: Record<VisualContent["type"], (said: string) => VisualContent> = {
  headline: (text) => ({ type: "headline", text }),
  number: (said) => ({ type: "number", value: /[\d₦$£€][\d.,%]*/.exec(said)?.[0] ?? "100", label: said }),
  quote: (text) => ({ type: "quote", author: "Name", source: "Where it's from", text, highlight: "" }),
  code: () => ({ type: "code", title: "example.ts", code: "const hello = \"world\";", highlightLines: [] }),
  list: (said) => ({ type: "list", title: said, items: ["First point", "Second point"] }),
  image: () => ({ type: "image", file: "", caption: "" }),
  scene: starterScene,
};

/** Everything you can do to an open project. */
export function useEditor(id: string) {
  const project = useProject(id);
  const playback = usePlayback();
  const [selection, setSelection] = useState<Selection>();
  const [panel, setPanel] = useState<Panel>();
  const [exporting, setExporting] = useState<string>();
  const working = useJobs().find((j) => isOpen(j) && j.label.endsWith(` ${id}`));
  const { plan, save } = project;

  const select = (next: Selection | undefined) => {
    setSelection(next);
    if (next) setPanel(undefined);
  };
  const togglePanel = (next: Panel) => {
    setSelection(undefined);
    setPanel((p) => (p === next ? undefined : next));
  };
  /** Open the picked words for correcting. */
  const fixWords = () => setPanel("words");

  /** The stretches of the original covered by these words, one per unbroken run. */
  const spans = (words: number[]): Range[] => {
    const out: Range[] = [];
    let previous = -2;
    for (const i of [...words].sort((a, b) => a - b)) {
      const w = plan!.words[i];
      if (i === previous + 1) out[out.length - 1].end = w.end;
      else out.push({ start: w.start, end: w.end });
      previous = i;
    }
    return out;
  };

  const cutWords = (words: number[]) => {
    const clips = spans(words).reduce(removeRange, plan!.clips);
    if (!clips.length) return void toast.info("That would cut the whole video. Leave at least one part in.");
    save({ clips });
    setSelection(undefined);
  };
  const bringBack = (range: Range) => save({ clips: restoreRange(plan!.clips, range) });
  const bringBackWords = (words: number[]) => {
    save({ clips: spans(words).reduce(restoreRange, plan!.clips) });
    setSelection(undefined);
  };

  const split = () => {
    const frame = playback.now();
    const seg = segments(plan!).find((s) => frame >= s.outFrom && frame < s.outFrom + s.frames);
    if (!seg) return;
    const clip = plan!.clips[seg.clip];
    const at = (seg.sourceFrom + frame - seg.outFrom) / plan!.fps;
    if (at - clip.start < MIN_CLIP || clip.end - at < MIN_CLIP) return void toast.info("Move the yellow marker further into a clip, then split.");
    const clips = [...plan!.clips];
    clips.splice(seg.clip, 1, { ...clip, end: at }, { ...clip, start: at });
    save({ clips });
    select({ type: "clip", index: seg.clip + 1 });
  };

  const remove = () => {
    if (!selection) return void toast.info("Pick some words, a clip or a visual first.");
    if (selection.type === "words") return cutWords(selection.words);
    if (selection.type === "visual") save({ visuals: plan!.visuals.filter((v) => v.id !== selection.id) });
    else if (plan!.clips.length === 1) return void toast.info("This is the only clip left, so it can't be cut.");
    else save({ clips: plan!.clips.filter((_, i) => i !== selection.index) });
    setSelection(undefined);
  };

  /** Show something from the first selected word to the last, or from where the marker is. */
  const addVisual = (type: VisualContent["type"], file?: string) => {
    let words = selection?.type === "words" ? selection.words : [];
    if (!words.length) {
      const frame = playback.now();
      words = wordsOnTimeline(plan!).filter((w) => w.to > frame).slice(0, 6).map((w) => w.index);
    }
    if (!words.length) return void toast.info("Make captions first, then pick the words it should appear on.");
    const chosen = words.map((i) => plan!.words[i]);
    const start = Math.min(...chosen.map((w) => w.start));
    const end = Math.min(plan!.source.duration, Math.max(start + 1.6, ...chosen.map((w) => w.end)));
    const content = STARTERS[type](chosen.map((w) => w.text).join(" "));
    if (content.type === "image" && file) content.file = file;
    const visual: Visual = { id: Math.random().toString(36).slice(2, 8), start, end, placement: "share", sound: "pop", content };
    save({ visuals: [...plan!.visuals, visual] });
    select({ type: "visual", id: visual.id });
  };
  const addPicture = async (picked: File) => {
    const { file } = await editorService.addFile(id, picked, "image").catch((e: Error) => (toast.error(e.message), { file: "" }));
    if (file) addVisual("image", file);
  };
  const changeVisual = (visualId: string, change: Partial<Visual>) => save({ visuals: plan!.visuals.map((v) => (v.id === visualId ? { ...v, ...change } : v)) });

  const punchIn = () => {
    if (plan!.clips.length < 2) return void toast.info("Cut the pauses first. Punch-in zooms every other clip.");
    const on = plan!.clips.some((c) => (c.zoom ?? 1) > 1);
    save({ clips: alternateZoom(plan!.clips, on ? 1 : 1.12) });
    toast.success(on ? "Zooms removed" : "Every other clip is now a little closer");
  };

  const run = async (action: "silence" | "transcribe" | "render") => {
    playback.pause();
    if (action === "transcribe" && plan!.words.length && !confirm("Listen again? This replaces the words you've corrected.")) return;
    const job = await editorService.run(id, action).catch((e: Error) => void toast.error(e.message));
    if (job && action === "render") setExporting(job.job);
  };

  return {
    ...project, id, playback, selection, select, panel, togglePanel, fixWords, closePanel: () => { setSelection(undefined); setPanel(undefined); }, working, exporting, closeExport: () => setExporting(undefined),
    cutWords, bringBack, bringBackWords, split, remove, addVisual, addPicture, changeVisual, punchIn, run,
  };
}

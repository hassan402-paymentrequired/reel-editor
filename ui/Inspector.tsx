import { useEffect, useState } from "react";
import type { CaptionStyle, Plan } from "../src/plan.ts";
import type { Patch } from "./api.ts";
import type { Selection } from "./Timeline.tsx";

type Props = { plan: Plan; selection?: Selection; save: (patch: Patch) => void };

const WordField = ({ value, commit }: { value: string; commit: (text: string) => void }) => {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      type="text"
      aria-label="Caption word"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && commit(text.trim().normalize("NFC"))}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
};

/** Moves freely while dragging and saves once, on release, so one drag is one undo step. */
const Slider = ({ label, value, min, max, commit }: { label: string; value: number; min: number; max: number; commit: (n: number) => void }) => {
  const [n, setN] = useState(value);
  useEffect(() => setN(value), [value]);
  const done = () => n !== value && commit(n);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={n} onChange={(e) => setN(Number(e.target.value))} onPointerUp={done} onKeyUp={done} onBlur={done} />
      <output>{n}</output>
    </label>
  );
};

const Colour = ({ label, value, commit }: { label: string; value: string; commit: (c: string) => void }) => {
  const [c, setC] = useState(value);
  useEffect(() => setC(value), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="color" value={c} onChange={(e) => setC(e.target.value)} onBlur={() => c !== value && commit(c)} />
    </label>
  );
};

export const Inspector = ({ plan, selection, save }: Props) => {
  const style = (captions: Partial<CaptionStyle>) => save({ captions });
  const c = plan.captions;
  const clip = selection?.type === "clip" ? plan.clips[selection.index] : undefined;
  return (
    <aside>
      {selection?.type === "caption" && (
        <section>
          <h2>Caption words</h2>
          {selection.words.map((i) => plan.words[i] && (
            <WordField key={i} value={plan.words[i].text} commit={(text) => save({ words: plan.words.map((w, n) => (n === i ? { ...w, text } : w)) })} />
          ))}
          <p>Press Enter to save. The timing stays the same.</p>
        </section>
      )}
      {clip && (
        <section>
          <h2>Clip {selection!.type === "clip" && selection!.index + 1}</h2>
          <p>{(clip.end - clip.start).toFixed(2)}s long, from {clip.start.toFixed(2)}s to {clip.end.toFixed(2)}s in the original.</p>
        </section>
      )}
      <section>
        <h2>Caption style</h2>
        <label className="field"><span>Show captions</span><input type="checkbox" checked={c.enabled} onChange={(e) => style({ enabled: e.target.checked })} /></label>
        <label className="field"><span>All capitals</span><input type="checkbox" checked={c.uppercase} onChange={(e) => style({ uppercase: e.target.checked })} /></label>
        <Slider label="Words at once" value={c.wordsPerCaption} min={1} max={8} commit={(wordsPerCaption) => style({ wordsPerCaption })} />
        <Slider label="Size" value={c.fontSize} min={24} max={220} commit={(fontSize) => style({ fontSize })} />
        <Slider label="Height" value={c.positionPercent} min={5} max={95} commit={(positionPercent) => style({ positionPercent })} />
        <Colour label="Text" value={c.color} commit={(color) => style({ color })} />
        <Colour label="Spoken word" value={c.highlightColor} commit={(highlightColor) => style({ highlightColor })} />
      </section>
    </aside>
  );
};

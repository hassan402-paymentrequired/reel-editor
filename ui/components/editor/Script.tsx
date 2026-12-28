import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/general/Button";
import { ScriptWordView } from "@/components/editor/ScriptWordView";
import { WordTools } from "@/components/editor/WordTools";
import { useEditorContext } from "@/hooks/useEditor";
import { useFrame } from "@/hooks/usePlayback";
import { useScript } from "@/hooks/useScript";
import { clock } from "@/lib/utils";

/** What you said, as text. Each word is as wide as it was slow. Cutting a word here cuts the video. */
export const Script = () => {
  const { plan, playback, selection, select, run, working } = useEditorContext();
  const paragraphs = useScript(plan);
  const line = useMemo(() => paragraphs.flatMap((p) => p.words), [paragraphs]);
  const current = useFrame(playback, (f) => line.findIndex((w) => !w.cut && f >= w.from && f < w.to));
  const anchor = useRef<number>(undefined);
  const [picking, setPicking] = useState(false);
  const picked = useMemo(() => new Set(selection?.type === "words" ? selection.words : []), [selection]);

  const pick = (to: number) => {
    const [a, b] = [anchor.current ?? to, to].sort((x, y) => x - y);
    select({ type: "words", words: line.slice(a, b + 1).map((w) => w.index) });
  };
  const start = (at: number, extend: boolean) => {
    if (!extend || anchor.current === undefined) anchor.current = at;
    setPicking(true);
    pick(at);
    if (!extend && !line[at].cut) playback.seek(line[at].from);
  };

  if (!line.length) {
    return (
      <section className="flex flex-col items-start justify-center gap-5 px-8 pb-12 lg:pl-[7%]">
        <h2 className="max-w-xl font-wide text-5xl font-extrabold leading-none tracking-[-0.03em]" style={{ fontStretch: "88%" }}>Turn what you said into words you can edit</h2>
        <p className="max-w-md text-base text-muted-foreground">It happens on your Mac, nothing is uploaded. Then cut a sentence by deleting it, or show something the moment you say it.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" disabled={!!working} onClick={() => run("transcribe")}>Turn speech into words</Button>
          <Button size="lg" variant="secondary" disabled={!!working} onClick={() => run("silence")}>Cut the pauses</Button>
        </div>
      </section>
    );
  }

  let position = 0;
  return (
    <section aria-label="Script" className="relative min-h-0 overflow-y-auto px-8 pb-24 pt-16 lg:pl-[7%]" onPointerDown={(e) => e.target === e.currentTarget && select(undefined)} onPointerUp={() => setPicking(false)} onPointerLeave={() => setPicking(false)}>
      <div className="flex max-w-[690px] flex-col gap-7">
        {paragraphs.map((p, n) => (
          <div key={n} className="grid grid-cols-[3.2rem_minmax(0,1fr)] items-baseline">
            <button type="button" aria-label={`Go to ${clock(p.from / plan.fps)}`} onClick={() => playback.seek(p.from)} className="justify-self-start rounded text-[13px] font-semibold tabular-nums text-muted-foreground hover:text-foreground">{clock(p.from / plan.fps)}</button>
            <p className="select-none font-wide text-[27px] font-semibold leading-[1.62] tracking-[-0.01em]">
              {p.words.map((w) => {
                const at = position++;
                return (
                  <ScriptWordView
                    key={`${w.index}-${at}`}
                    word={w}
                    current={at === current}
                    playing={playback.playing}
                    picked={picked.has(w.index)}
                    onStart={(extend) => start(at, extend)}
                    onReach={() => picking && pick(at)}
                    openVisual={(id) => { select({ type: "visual", id }); playback.seek(Math.max(0, w.from + 20)); }}
                    visual={plan.visuals.find((v) => v.id === w.visuals.find((x) => !line[at - 1]?.visuals.includes(x)))}
                  />
                );
              })}
            </p>
          </div>
        ))}
      </div>
      {!picking && <WordTools />}
    </section>
  );
};

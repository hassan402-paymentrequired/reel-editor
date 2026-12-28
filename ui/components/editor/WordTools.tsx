import { wordsOnTimeline, type VisualContent } from "@engine/plan";
import { Pencil, RotateCcw, Scissors } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { VISUAL_KINDS } from "@/components/editor/visualKinds";
import { Button } from "@/components/general/Button";
import { Hint } from "@/components/general/Hint";
import { useEditorContext } from "@/hooks/useEditor";

/** Floats beside the words you picked. */
export const WordTools = () => {
  const { plan, selection, cutWords, bringBackWords, fixWords, addVisual, addPicture } = useEditorContext();
  const ref = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLInputElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>();
  const words = selection?.type === "words" ? selection.words : undefined;

  useLayoutEffect(() => {
    const el = ref.current;
    const page = el?.parentElement;
    if (!words || !el || !page) return;
    const find = (i: number) => page.querySelector(`[data-word="${i}"]`)?.getBoundingClientRect();
    const first = find(words[0]);
    const last = find(words.at(-1)!);
    if (!first || !last) return;
    const frame = page.getBoundingClientRect();
    const above = first.top - frame.top > el.offsetHeight + 14;
    setPlace({
      left: Math.max(12, Math.min(frame.width - el.offsetWidth - 20, first.left - frame.left)),
      top: page.scrollTop + (above ? first.top - frame.top - el.offsetHeight - 8 : last.bottom - frame.top + 8),
    });
  }, [words]);

  if (!words) return null;
  const present = new Set(wordsOnTimeline(plan).map((w) => w.index));
  const allCut = words.every((i) => !present.has(i));
  return (
    <div ref={ref} role="toolbar" aria-label="Selected words" className="absolute z-10 flex items-center gap-1 rounded-full bg-card p-1.5 shadow-[0_2px_4px_rgba(23,33,31,0.08),0_18px_44px_-16px_rgba(23,33,31,0.5)]" style={{ ...place, visibility: place ? "visible" : "hidden" }}>
      {allCut ? (
        <Button size="sm" onClick={() => bringBackWords(words)}><RotateCcw />Bring back</Button>
      ) : (
        <>
          <Button size="sm" variant="ghost" className="text-cut hover:text-cut" onClick={() => cutWords(words)}><Scissors />Cut</Button>
          <Button size="sm" variant="ghost" onClick={fixWords}><Pencil />Fix</Button>
          <span className="px-2 text-[13px] font-semibold text-muted-foreground">Show</span>
          {(Object.keys(VISUAL_KINDS) as VisualContent["type"][]).map((type) => {
            const { label, icon: Icon } = VISUAL_KINDS[type];
            return (
              <Hint key={type} label={label} side="top">
                <Button size="icon" variant="ghost" aria-label={`Show a ${label.toLowerCase()}`} className="size-8 text-show hover:text-show" onClick={() => (type === "image" ? picture.current?.click() : addVisual(type))}><Icon /></Button>
              </Hint>
            );
          })}
          <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void addPicture(f); e.target.value = ""; }} />
        </>
      )}
    </div>
  );
};

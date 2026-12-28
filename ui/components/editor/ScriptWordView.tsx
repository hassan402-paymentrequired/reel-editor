import type { Visual } from "@engine/plan";
import { memo, useEffect, useRef } from "react";
import { VISUAL_KINDS, visualTitle } from "@/components/editor/visualKinds";
import type { ScriptWord } from "@/hooks/useScript";
import { cn } from "@/lib/utils";

type Props = { word: ScriptWord; current: boolean; playing: boolean; picked: boolean; visual?: Visual; onStart: (extend: boolean) => void; onReach: () => void; openVisual: (id: string) => void };

export const ScriptWordView = memo(({ word: w, current, playing, picked, visual, onStart, onReach, openVisual }: Props) => {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (current && playing) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current, playing]);
  const Icon = visual && VISUAL_KINDS[visual.content.type].icon;
  return (
    <>
      {w.jump && !w.cut && <i aria-hidden title="Something is cut here" className="mr-1.5 inline-block h-[0.95em] w-[3px] -rotate-6 rounded-full bg-cut align-[-0.12em]" />}
      {visual && Icon && (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => openVisual(visual.id)} title={visualTitle(visual.content)} aria-label={`Edit ${VISUAL_KINDS[visual.content.type].label.toLowerCase()}: ${visualTitle(visual.content)}`} className="mr-1.5 inline-flex size-7 items-center justify-center rounded-lg bg-show align-[-0.18em] text-background transition-transform hover:scale-110">
          <Icon className="size-4" strokeWidth={2.4} />
        </button>
      )}
      <span
        ref={ref}
        data-word={w.index}
        onPointerDown={(e) => e.button === 0 && onStart(e.shiftKey)}
        onPointerEnter={onReach}
        className={cn(
          "cursor-pointer rounded-md px-[0.09em] py-[0.05em] transition-colors duration-100 [box-decoration-break:clone]",
          w.visuals.length > 0 && !w.cut && "underline decoration-show decoration-[3px] underline-offset-[7px]",
          w.cut && "text-muted-foreground/70 line-through decoration-cut decoration-[3px]",
          picked ? "bg-primary text-primary-foreground" : current ? "bg-now text-[#17211f]" : "hover:bg-card",
        )}
        style={{ fontStretch: `${w.width}%` }}
      >
        {w.text || "…"}
      </span>{" "}
    </>
  );
});

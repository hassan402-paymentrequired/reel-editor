import { X } from "lucide-react";
import type { ReactNode } from "react";
import { CaptionPanel } from "@/components/editor/panels/CaptionPanel";
import { ClipPanel } from "@/components/editor/panels/ClipPanel";
import { ColourPanel } from "@/components/editor/panels/ColourPanel";
import { MusicPanel } from "@/components/editor/panels/MusicPanel";
import { VisualPanel } from "@/components/editor/panels/VisualPanel";
import { WordsPanel } from "@/components/editor/panels/WordsPanel";
import { Button } from "@/components/general/Button";
import { useEditorContext } from "@/hooks/useEditor";

export const DetailPanel = () => {
  const { plan, selection, panel, closePanel } = useEditorContext();
  let title = "";
  let body: ReactNode;
  const visual = selection?.type === "visual" ? plan.visuals.find((v) => v.id === selection.id) : undefined;
  if (visual) [title, body] = ["On screen", <VisualPanel key={visual.id} visual={visual} />];
  else if (selection?.type === "words" && panel === "words") [title, body] = [selection.words.length > 1 ? "Fix these words" : "Fix this word", <WordsPanel key={selection.words.join()} words={selection.words} />];
  else if (selection?.type === "clip" && plan.clips[selection.index]) [title, body] = [`Clip ${selection.index + 1}`, <ClipPanel key={selection.index} index={selection.index} />];
  else if (panel === "captions") [title, body] = ["Captions", <CaptionPanel />];
  else if (panel === "colours") [title, body] = ["Colours", <ColourPanel />];
  else if (panel === "music") [title, body] = ["Music", <MusicPanel />];
  if (!body) return <div className="w-6" />;
  return (
    <aside className="mb-12 mr-5 mt-1 flex w-[312px] flex-col overflow-hidden rounded-3xl bg-card animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="flex items-center justify-between py-3 pl-5 pr-3">
        <h2 className="font-wide text-lg font-bold tracking-tight" style={{ fontStretch: "112%" }}>{title}</h2>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Close" onClick={closePanel}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-6 pt-1">{body}</div>
    </aside>
  );
};

import { AudioLines, Captions, Ear, FoldHorizontal, Music, Palette, Pause, Play, Scissors, SquareSplitHorizontal, Undo2, ZoomIn } from "lucide-react";
import { Dock } from "@/components/custom/blocks/DockBlock";
import { useEditorContext } from "@/hooks/useEditor";

export const EditorDock = () => {
  const { playback, split, remove, undo, run, punchIn, togglePanel, panel, plan } = useEditorContext();
  const icon = (I: typeof Play) => <I className="size-full" strokeWidth={2.1} />;
  return (
    <div className="pointer-events-none absolute inset-x-0 -top-9 z-20 flex justify-center">
      <Dock
        className="pointer-events-auto"
        baseSize={40}
        magnification={54}
        distance={90}
        containerHeight={66}
        gap={7}
        items={[
          { id: "play", label: playback.playing ? "Pause (space)" : "Play (space)", icon: icon(playback.playing ? Pause : Play), onClick: playback.toggle },
          { id: "split", label: "Split here (S)", icon: icon(SquareSplitHorizontal), onClick: split },
          { id: "cut", label: "Cut selection (delete)", icon: icon(Scissors), onClick: remove },
          { id: "undo", label: "Undo", icon: icon(Undo2), onClick: () => void undo() },
          { id: "pauses", label: "Cut the pauses", icon: icon(FoldHorizontal), onClick: () => void run("silence") },
          { id: "listen", label: plan.words.length ? "Listen again" : "Turn speech into words", icon: icon(Ear), onClick: () => void run("transcribe") },
          { id: "zoom", label: "Punch in and out", icon: icon(ZoomIn), onClick: punchIn },
          { id: "captions", label: "Captions", icon: icon(Captions), onClick: () => togglePanel("captions"), isActive: panel === "captions" },
          { id: "colours", label: "Colours", icon: icon(Palette), onClick: () => togglePanel("colours"), isActive: panel === "colours" },
          { id: "music", label: "Music", icon: icon(plan.music ? AudioLines : Music), onClick: () => togglePanel("music"), isActive: panel === "music" },
        ]}
      />
    </div>
  );
};

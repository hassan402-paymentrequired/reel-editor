import { LayoutGrid } from "lucide-react";
import { Button } from "@/components/general/Button";
import { Hint } from "@/components/general/Hint";
import { ThemeToggle } from "@/components/general/ThemeToggle";
import { useEditorContext } from "@/hooks/useEditor";
import { openLibrary } from "@/hooks/useRoute";

const DOING: [string, string][] = [["Silence", "Cutting pauses"], ["Transcription", "Listening to you"], ["Render", "Exporting"], ["Preview", "Claude is checking a frame"]];

export const EditorHeader = () => {
  const { plan, save, working, claudeEdited, run } = useEditorContext();
  const doing = working && (DOING.find(([start]) => working.label.startsWith(start))?.[1] ?? working.label);
  return (
    <header className="flex items-center gap-3 px-5 py-3">
      <Hint label="All videos">
        <Button variant="ghost" size="icon" aria-label="All videos" onClick={openLibrary}><LayoutGrid /></Button>
      </Hint>
      <input
        key={plan.name}
        aria-label="Video name"
        defaultValue={plan.name}
        onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== plan.name) save({ name }); else e.target.value = plan.name; }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="min-w-0 max-w-md flex-1 truncate rounded-lg bg-transparent px-2 py-1 font-wide text-xl font-bold tracking-tight hover:bg-card focus:bg-card"
        style={{ fontStretch: "115%" }}
      />
      <div role="status" className="flex min-w-0 flex-1 justify-end text-[13px] font-semibold">
        {doing ? (
          <span className="flex items-center gap-2.5 rounded-full bg-card py-1.5 pl-3 pr-3.5">
            <span className="h-2 w-16 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-now transition-[width] duration-300" style={{ width: `${Math.max(8, working.progress * 100)}%` }} /></span>
            {doing}
          </span>
        ) : claudeEdited ? <span className="rounded-full bg-show-soft px-3.5 py-1.5 text-show">Claude just edited this</span> : null}
      </div>
      <ThemeToggle />
      <Button size="lg" onClick={() => run("render")} disabled={!!working}>Export</Button>
    </header>
  );
};

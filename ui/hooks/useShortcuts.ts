import { useEffect, useRef } from "react";
import type { Editor } from "@/hooks/useEditor";

export function useShortcuts(editor: Editor) {
  const latest = useRef(editor);
  latest.current = editor;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { plan, playback, undo, split, remove, select, closePanel } = latest.current;
      const on = e.target as HTMLElement;
      if (!plan || on.closest("input, textarea, [contenteditable], [role=dialog]")) return;
      if (e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey)) {
        select(undefined);
        void undo();
      } else if (e.metaKey || e.ctrlKey || e.altKey) return;
      else if (e.key === " " && !on.closest("button")) playback.toggle();
      else if (e.key.toLowerCase() === "s") split();
      else if (e.key === "Backspace" || e.key === "Delete") remove();
      else if (e.key === "Escape") closePanel();
      else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !on.closest("[role=slider], [role=radiogroup]")) playback.seek(playback.now() + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 15 : 1));
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
}

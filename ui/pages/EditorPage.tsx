import { DetailPanel } from "@/components/editor/DetailPanel";
import { EditorDock } from "@/components/editor/EditorDock";
import { EditorHeader } from "@/components/editor/EditorHeader";
import { ExportDialog } from "@/components/editor/ExportDialog";
import { Ribbon } from "@/components/editor/Ribbon";
import { Script } from "@/components/editor/Script";
import { Stage } from "@/components/editor/Stage";
import { ErrorNote } from "@/components/general/ErrorNote";
import { EditorContext, useEditor } from "@/hooks/useEditor";
import { openLibrary } from "@/hooks/useRoute";
import { useShortcuts } from "@/hooks/useShortcuts";

export const EditorPage = ({ id }: { id: string }) => {
  const editor = useEditor(id);
  useShortcuts(editor);
  if (!editor.plan) return editor.error ? <ErrorNote message={editor.error} retry={openLibrary} label="Go to all videos" page /> : null;
  return (
    <EditorContext value={editor}>
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
        <EditorHeader />
        <main className="grid min-h-0 grid-cols-[minmax(0,1fr)_auto_auto]">
          <Script />
          <DetailPanel />
          <Stage />
        </main>
        <footer className="relative min-w-0">
          <EditorDock />
          <Ribbon />
        </footer>
      </div>
      <ExportDialog />
    </EditorContext>
  );
};

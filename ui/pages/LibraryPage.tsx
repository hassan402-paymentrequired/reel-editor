import { ErrorNote } from "@/components/general/ErrorNote";
import { LibraryHeader } from "@/components/library/LibraryHeader";
import { ImportClip } from "@/components/library/ImportClip";
import { ProjectShelf } from "@/components/library/ProjectShelf";
import { useLibrary } from "@/hooks/useLibrary";
import { openProject } from "@/hooks/useRoute";

export const LibraryPage = () => {
  const { data, error, refresh, shape, setShape, importClip, importing, progress } = useLibrary();
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 pb-20 sm:px-8">
        <LibraryHeader />
        {error && <ErrorNote message={error} retry={refresh} />}
        <ImportClip shape={shape} setShape={setShape} importClip={importClip} importing={importing} progress={progress} />
        <ProjectShelf projects={data} open={openProject} />
      </div>
    </div>
  );
};

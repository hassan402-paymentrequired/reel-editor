import { Toaster } from "@/components/custom/blocks/SonnerBlock";
import { TooltipProvider } from "@/components/custom/blocks/TooltipBlock";
import { useJobToasts } from "@/hooks/useJobs";
import { useRoute } from "@/hooks/useRoute";
import { EditorPage } from "@/pages/EditorPage";
import { LibraryPage } from "@/pages/LibraryPage";

export const App = () => {
  const project = useRoute();
  useJobToasts();
  return (
    <TooltipProvider>
      {project ? <EditorPage key={project} id={project} /> : <LibraryPage />}
      <Toaster position="top-center" />
    </TooltipProvider>
  );
};

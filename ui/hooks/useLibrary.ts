import { useCallback, useEffect, useState } from "react";
import { useJobs, waitForJob } from "@/hooks/useJobs";
import { openProject } from "@/hooks/useRoute";
import { editorService, type ProjectInfo, type Shape } from "@/services/editor";

export function useLibrary() {
  const [data, setData] = useState<ProjectInfo[]>();
  const [error, setError] = useState("");
  const [shape, setShape] = useState<Shape>("vertical");
  const [importing, setImporting] = useState<string>();
  const progress = useJobs().find((j) => j.label.startsWith("Import"))?.progress ?? 0;

  const refresh = useCallback(() => editorService.projects().then((p) => { setData(p); setError(""); }, (e: Error) => setError(e.message)), []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  const importClip = async (file?: File) => {
    if (!file || importing) return;
    setImporting(file.name);
    setError("");
    try {
      const { job } = await editorService.importClip(file, shape);
      const done = await waitForJob(job);
      const id = /^Imported\. ([a-z0-9-]+):/.exec(done?.result ?? "")?.[1] ?? (await editorService.projects())[0]?.id;
      if (id) openProject(id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(undefined);
    }
  };
  return { data, isLoading: !data && !error, error, refresh, shape, setShape, importClip, importing, progress };
}

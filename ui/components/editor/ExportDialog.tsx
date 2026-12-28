import { useJobs } from "@/hooks/useJobs";
import { useEditorContext } from "@/hooks/useEditor";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/custom/blocks/DialogBlock";
import { Button } from "@/components/general/Button";
import { StretchProgress } from "@/components/general/StretchProgress";

export const ExportDialog = () => {
  const { exporting, closeExport, plan } = useEditorContext();
  const job = useJobs().find((j) => j.id === exporting);
  const file = job?.status === "done" ? /([a-z0-9-]+-v\d+\.mp4) \(/.exec(job.result ?? "")?.[1] : undefined;
  return (
    <Dialog open={!!exporting} onOpenChange={(open) => !open && closeExport()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{file ? "Your video is ready" : job?.status === "failed" ? "The export didn't finish" : "Making your video"}</DialogTitle>
          <DialogDescription>
            {file ? "It's also saved in your ReelEditor folder." : job?.status === "failed" ? job.error : "You can close this and keep editing. The export won't change."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {file ? (
            <video controls autoPlay muted src={`/media/${plan.id}/${file}`} className="mx-auto max-h-[50vh] rounded-2xl" />
          ) : job?.status !== "failed" && <StretchProgress word="Exporting" value={job?.progress ?? 0} className="py-8 text-5xl" />}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={closeExport}>Close</Button>
          {file && <Button onClick={() => { const a = document.createElement("a"); a.href = `/media/${plan.id}/${file}`; a.download = file; a.click(); }}>Save video</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

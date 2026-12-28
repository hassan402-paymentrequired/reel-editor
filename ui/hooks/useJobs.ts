import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@/components/custom/blocks/sonner-store";
import { editorService, type JobInfo } from "@/services/editor";

// One poller for the whole app. It sees Claude's jobs as well as yours.
let jobs: JobInfo[] = [];
let timer: number | undefined;
const listeners = new Set<() => void>();

async function poll() {
  jobs = await editorService.jobs().catch(() => jobs);
  listeners.forEach((l) => l());
  if (listeners.size) timer = window.setTimeout(poll, jobs.some((j) => j.status === "running" || j.status === "queued") ? 400 : 1200);
  else timer = undefined;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= window.setTimeout(poll, 0);
  return () => void listeners.delete(listener);
}

export const useJobs = () => useSyncExternalStore(subscribe, () => jobs);
export const isOpen = (job?: JobInfo) => job?.status === "running" || job?.status === "queued";

export async function waitForJob(id: string): Promise<JobInfo | undefined> {
  for (;;) {
    await new Promise((r) => setTimeout(r, 400));
    const job = (await editorService.jobs()).find((j) => j.id === id);
    if (job?.status === "failed") throw new Error(job.error);
    if (!isOpen(job)) return job;
  }
}

const seen = new Map<string, JobInfo["status"]>();
let first = true;

/** Say how each slow step ended, whoever started it. */
export function useJobToasts() {
  const list = useJobs();
  useEffect(() => {
    for (const job of list) {
      const before = seen.get(job.id);
      seen.set(job.id, job.status);
      if (before === job.status || (first && !isOpen(job))) continue;
      if (job.status === "failed") toast.error(`${job.label} didn't finish`, { description: job.error });
      else if (job.status === "done" && !/^(Render|Preview|Import)/.test(job.label)) {
        toast.success(job.label.startsWith("Transcription") ? "Your words are ready to edit" : (job.result?.split("\n")[0] ?? "Done"));
      }
    }
    if (list.length) first = false;
  }, [list]);
}

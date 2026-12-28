import { randomUUID } from "node:crypto";

// Slow work runs here one at a time. Claude gets a job id back instead of a timeout.
export type Job = {
  id: string;
  label: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  result?: string;
  error?: string;
  finished: Promise<void>;
};

const jobs = new Map<string, Job>();
let tail: Promise<void> = Promise.resolve();

export function enqueue(label: string, work: (progress: (fraction: number) => void) => Promise<string>): Job {
  const job: Job = { id: randomUUID().slice(0, 8), label, status: "queued", progress: 0, finished: Promise.resolve() };
  job.finished = tail.then(async () => {
    job.status = "running";
    try {
      job.result = await work((f) => (job.progress = Math.min(1, Math.max(0, f))));
      job.progress = 1;
      job.status = "done";
    } catch (e) {
      job.error = e instanceof Error ? e.message : String(e);
      job.status = "failed";
    }
  });
  tail = job.finished;
  jobs.set(job.id, job);
  return job;
}

export function getJob(id: string): Job {
  const job = jobs.get(id);
  if (!job) throw new Error(`No job "${id}". Jobs are forgotten when the editor restarts.`);
  return job;
}

/** Everything unfinished, plus the latest finished job so the timeline can show how it ended. */
export function recentJobs() {
  const all = [...jobs.values()];
  const open = all.filter((j) => j.status === "queued" || j.status === "running");
  return (open.length ? open : all.slice(-1)).map(({ finished: _, ...job }) => job);
}

/** Wait a little, then report. Keeps every tool call well under the client's timeout. */
export async function report(job: Job, waitMs = 25_000): Promise<string> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([job.finished, new Promise<void>((r) => (timer = setTimeout(r, waitMs)))]);
  clearTimeout(timer);
  if (job.status === "done") return job.result ?? "Done.";
  if (job.status === "failed") throw new Error(`${job.label} failed: ${job.error}`);
  return `${job.label} is ${job.status} (${Math.round(job.progress * 100)}%). Job id: ${job.id}. Call job_status to keep waiting.`;
}

import type { CaptionStyle, Plan, Range, Word } from "../src/plan.ts";

export type JobInfo = { id: string; label: string; status: "queued" | "running" | "done" | "failed"; progress: number; result?: string; error?: string };
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/${path}`, init);
  const body = await res.json();
  if (!res.ok) throw new ApiError(body.error ?? "Something went wrong", res.status);
  return body as T;
}
const post = <T,>(path: string, body: unknown = {}) => call<T>(path, { method: "POST", body: JSON.stringify(body) });

export type Patch = { clips?: Range[]; words?: Word[]; captions?: Partial<CaptionStyle> };
export const api = {
  projects: () => call<{ id: string; name: string }[]>("projects"),
  plan: (id: string) => call<Plan>(`projects/${id}`),
  patch: (id: string, version: number, patch: Patch) => call<Plan>(`projects/${id}`, { method: "PATCH", body: JSON.stringify({ version, ...patch }) }),
  undo: (id: string) => post<Plan>(`projects/${id}/undo`),
  run: (id: string, action: "silence" | "transcribe" | "render") => post<{ job: string }>(`projects/${id}/${action}`),
  jobs: () => call<JobInfo[]>("jobs"),
  upload: (file: File, shape: string) =>
    call<{ job: string }>(`import?${new URLSearchParams({ name: file.name, shape })}`, { method: "POST", body: file }),
};

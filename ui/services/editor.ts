import type { CaptionStyle, Clip, Look, Music, Plan, Visual, Word } from "@engine/plan";

export type JobInfo = { id: string; label: string; status: "queued" | "running" | "done" | "failed"; progress: number; result?: string; error?: string };
export type ProjectInfo = { id: string; name: string; createdAt: string; seconds: number; width: number; height: number };
export type Shape = "vertical" | "square" | "horizontal";
export type Patch = { name?: string; clips?: Clip[]; words?: Word[]; captions?: Partial<CaptionStyle>; visuals?: Visual[]; look?: Partial<Look>; music?: Music | null };

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, init);
  } catch {
    throw new ApiError("Can't reach the editor. Open Claude, or run npm start.", 0);
  }
  const body = await res.json();
  if (!res.ok) throw new ApiError(body.error ?? "Something went wrong", res.status);
  return body as T;
}
const post = <T,>(path: string, body: unknown = {}) => call<T>(path, { method: "POST", body: JSON.stringify(body) });

export const editorService = {
  projects: () => call<ProjectInfo[]>("projects"),
  plan: (id: string) => call<Plan>(`projects/${id}`),
  patch: (id: string, version: number, patch: Patch) => call<Plan>(`projects/${id}`, { method: "PATCH", body: JSON.stringify({ version, ...patch }) }),
  undo: (id: string) => post<Plan>(`projects/${id}/undo`),
  run: (id: string, action: "silence" | "transcribe" | "render") => post<{ job: string }>(`projects/${id}/${action}`),
  jobs: () => call<JobInfo[]>("jobs"),
  importClip: (file: File, shape: Shape) => call<{ job: string }>(`import?${new URLSearchParams({ name: file.name, shape })}`, { method: "POST", body: file }),
  addFile: (id: string, file: File, kind: "image" | "music") => call<{ file: string }>(`projects/${id}/files?${new URLSearchParams({ name: file.name, kind })}`, { method: "POST", body: file }),
  peaks: (id: string) => fetch(`/media/${id}/peaks.json`).then((r) => r.json() as Promise<number[]>),
};

import { mkdir, readFile, readdir, rename, rmdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { defaultCaptions, defaultLook, type Plan } from "./plan.ts";

export const HOME = process.env.REEL_EDITOR_HOME ?? path.join(homedir(), "ReelEditor");
export const PROJECTS = path.join(HOME, "projects");
export const MODELS = path.join(HOME, "models");

const HISTORY_LIMIT = 30;

export function projectDir(id: string): string {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`"${id}" is not a valid project id`);
  return path.join(PROJECTS, id);
}
const planFile = (id: string) => path.join(projectDir(id), "plan.json");
const historyFile = (id: string) => path.join(projectDir(id), "history.json");

export async function loadPlan(id: string): Promise<Plan> {
  try {
    const plan = JSON.parse(await readFile(planFile(id), "utf8")) as Plan;
    // Fill in anything a project made by an older version doesn't have.
    return { ...plan, captions: { ...defaultCaptions, ...plan.captions }, visuals: plan.visuals ?? [], look: { ...defaultLook, ...plan.look }, music: plan.music ?? null };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`No project called "${id}". Use list_projects.`);
    throw e;
  }
}

async function writeJson(file: string, value: unknown) {
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2));
  await rename(tmp, file);
}

export async function createPlan(plan: Plan): Promise<void> {
  await mkdir(projectDir(plan.id), { recursive: true });
  await writeJson(planFile(plan.id), plan);
  await writeJson(historyFile(plan.id), []);
}

async function loadHistory(id: string): Promise<Plan[]> {
  try {
    return JSON.parse(await readFile(historyFile(id), "utf8")) as Plan[];
  } catch {
    return [];
  }
}

// One change at a time, even when Claude and the timeline run as separate programs.
// Making a folder either succeeds or fails outright, so it works as a lock between them.
async function lockProject(id: string): Promise<() => Promise<void>> {
  const dir = path.join(projectDir(id), ".lock");
  await loadPlan(id);
  for (let tries = 0; tries < 200; tries++) {
    try {
      await mkdir(dir);
      return () => rmdir(dir).catch(() => undefined);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      const age = await stat(dir).then((s) => Date.now() - s.mtimeMs, () => 0);
      if (age > 10_000) await rmdir(dir).catch(() => undefined); // left behind by a crash
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  throw new Error("The project is busy. Try again.");
}

export class VersionConflict extends Error {}

export async function changePlan(id: string, change: (plan: Plan) => Plan, expectedVersion?: number): Promise<Plan> {
  const unlock = await lockProject(id);
  try {
    const before = await loadPlan(id);
    if (expectedVersion !== undefined && before.version !== expectedVersion) throw new VersionConflict("The project changed in the meantime.");
    const after = { ...change(structuredClone(before)), version: before.version + 1 };
    await writeJson(historyFile(id), [...(await loadHistory(id)), before].slice(-HISTORY_LIMIT));
    await writeJson(planFile(id), after);
    return after;
  } finally {
    await unlock();
  }
}

export async function undo(id: string): Promise<Plan> {
  const unlock = await lockProject(id);
  try {
    const history = await loadHistory(id);
    const previous = history.pop();
    if (!previous) throw new Error("Nothing to undo.");
    const after = { ...previous, version: (await loadPlan(id)).version + 1 };
    await writeJson(planFile(id), after);
    await writeJson(historyFile(id), history);
    return after;
  } finally {
    await unlock();
  }
}

export async function listPlans(): Promise<Plan[]> {
  await mkdir(PROJECTS, { recursive: true });
  const plans: Plan[] = [];
  for (const entry of await readdir(PROJECTS, { withFileTypes: true })) {
    if (entry.isDirectory()) await loadPlan(entry.name).then((p) => plans.push(p), () => undefined);
  }
  return plans.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

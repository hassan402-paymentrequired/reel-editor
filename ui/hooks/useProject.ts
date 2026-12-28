import type { Plan } from "@engine/plan";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/custom/blocks/sonner-store";
import { ApiError, editorService, type Patch } from "@/services/editor";

/** Loads a project, saves changes to it, and picks up changes Claude makes at the same time. */
export function useProject(id: string) {
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState("");
  const [claudeEdited, setClaudeEdited] = useState(false);
  const latest = useRef(plan);
  latest.current = plan;
  // While you're dragging or saving, changes from outside wait.
  const busy = useRef(false);

  useEffect(() => {
    let stopped = false;
    let timer: number;
    let fade: number;
    const check = async () => {
      if (!busy.current) {
        try {
          const fresh = await editorService.plan(id);
          if (stopped) return;
          setError("");
          const known = latest.current;
          if (!busy.current && (!known || fresh.version > known.version)) {
            if (known) {
              setClaudeEdited(true);
              clearTimeout(fade);
              fade = window.setTimeout(() => setClaudeEdited(false), 4000);
            }
            latest.current = fresh;
            setPlan(fresh);
          }
        } catch (e) {
          if (!stopped) setError((e as Error).message);
        }
      }
      if (!stopped) timer = window.setTimeout(check, 900);
    };
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(fade);
    };
  }, [id]);

  const accept = useCallback((next: Plan) => {
    latest.current = next;
    setPlan(next);
  }, []);

  /** Version after the newest finished save, while more are waiting. */
  const saved = useRef<number>(undefined);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const save = useCallback((patch: Patch) => {
    const before = latest.current;
    if (!before) return;
    busy.current = true;
    accept({ ...before, ...patch, captions: { ...before.captions, ...patch.captions }, look: { ...before.look, ...patch.look } } as Plan);
    let version = before.version;
    queue.current = queue.current.then(async () => {
      version = saved.current ?? version;
      const send = async () => {
        try {
          return await editorService.patch(id, version, patch);
        } catch (e) {
          if (!(e instanceof ApiError) || e.status !== 409) throw e;
          // Claude saved first. If it touched something else, both edits can stand.
          const fresh = await editorService.plan(id);
          const same = (Object.keys(patch) as (keyof Patch)[]).every((k) => JSON.stringify(fresh[k]) === JSON.stringify(before[k]));
          if (!same) throw e;
          accept({ ...fresh, ...patch, captions: { ...fresh.captions, ...patch.captions }, look: { ...fresh.look, ...patch.look } } as Plan);
          return editorService.patch(id, fresh.version, patch);
        }
      };
      try {
        const after = await send();
        saved.current = after.version;
        accept({ ...latest.current!, version: after.version });
      } catch (e) {
        accept(await editorService.plan(id).catch(() => before));
        toast.error(e instanceof ApiError && e.status === 409 ? "Claude changed this at the same moment, so your last edit wasn't kept. Try it again." : (e as Error).message);
      }
    });
    const mine = queue.current;
    void mine.then(() => {
      if (queue.current !== mine) return;
      saved.current = undefined;
      busy.current = false;
    });
  }, [accept, id]);
  const undo = useCallback(async () => {
    await queue.current;
    await editorService.undo(id).then(accept, (e: Error) => toast.info(e.message));
  }, [accept, id]);

  return { plan, error, claudeEdited, save, undo, preview: accept, busy };
}

import { Player, type PlayerRef } from "@remotion/player";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Reel } from "../remotion/Reel.tsx";
import { MIN_CLIP, outputFrames, segments, type Plan } from "../src/plan.ts";
import { api, ApiError, type JobInfo, type Patch } from "./api.ts";
import { Inspector } from "./Inspector.tsx";
import { Timeline, type Selection } from "./Timeline.tsx";

export const App = () => {
  const [projects, setProjects] = useState<{ id: string; name: string }[]>();
  const [id, setId] = useState(() => location.hash.slice(1));
  const [plan, setPlan] = useState<Plan>();
  const [jobs, setJobs] = useState<JobInfo[]>([]);
  const [error, setError] = useState("");
  const [selection, setSelection] = useState<Selection>();
  const [shape, setShape] = useState("vertical");
  const [uploading, setUploading] = useState(false);
  const player = useRef<PlayerRef>(null);
  // While a drag or save is under way, updates from disk wait.
  const busy = useRef(false);
  const planRef = useRef(plan);
  planRef.current = plan;

  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : String(e)), []);

  useEffect(() => {
    const onHash = () => setId(location.hash.slice(1));
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  // Claude may be editing the same project, so keep checking for changes.
  useEffect(() => {
    let stopped = false;
    let timer: number;
    const tick = async () => {
      try {
        const [list, running] = await Promise.all([api.projects(), api.jobs()]);
        if (stopped) return;
        setProjects(list);
        setJobs(running);
        const current = list.find((p) => p.id === id) ?? list[0];
        if (current && current.id !== id) location.hash = current.id;
        else if (current && !busy.current) {
          const fresh = await api.plan(id);
          if (!stopped && !busy.current && (planRef.current?.id !== fresh.id || planRef.current.version !== fresh.version)) setPlan(fresh);
        }
      } catch (e) {
        if (!stopped) setError(e instanceof ApiError ? e.message : "Lost contact with the editor. Is it still running?");
      }
      if (!stopped) timer = window.setTimeout(tick, 900);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id]);

  useEffect(() => setSelection(undefined), [id]);

  const save = useCallback(async (patch: Patch) => {
    const before = planRef.current;
    if (!before) return;
    busy.current = true;
    setError("");
    setPlan({ ...before, ...patch, captions: { ...before.captions, ...patch.captions } });
    try {
      setPlan(await api.patch(before.id, before.version, patch));
    } catch (e) {
      setPlan(await api.plan(before.id).catch(() => before));
      if (e instanceof ApiError && e.status === 409) setError("Claude changed this project at the same moment, so your last edit wasn't kept. Try it again.");
      else fail(e);
    } finally {
      busy.current = false;
    }
  }, [fail]);

  const undo = useCallback(async () => {
    if (!planRef.current) return;
    setError("");
    setSelection(undefined);
    await api.undo(planRef.current.id).then(setPlan, fail);
  }, [fail]);

  const split = useCallback(() => {
    const p = planRef.current;
    const frame = player.current?.getCurrentFrame();
    if (!p || frame === undefined) return;
    const seg = segments(p).find((s) => frame >= s.outFrom && frame < s.outFrom + s.frames);
    if (!seg) return;
    const clip = p.clips[seg.clip]!;
    const at = (seg.sourceFrom + frame - seg.outFrom) / p.fps;
    if (at - clip.start < MIN_CLIP || clip.end - at < MIN_CLIP) return setError("Move the playhead further into a clip to split it.");
    const clips = [...p.clips];
    clips.splice(seg.clip, 1, { start: clip.start, end: at }, { start: at, end: clip.end });
    void save({ clips });
    setSelection({ type: "clip", index: seg.clip + 1 });
  }, [save]);

  const remove = useCallback(() => {
    const p = planRef.current;
    if (!p || !selection) return;
    if (selection.type === "clip") {
      if (p.clips.length === 1) return setError("This is the only clip left, so it can't be deleted.");
      void save({ clips: p.clips.filter((_, i) => i !== selection.index) });
    } else {
      const hide = new Set(selection.words);
      void save({ words: p.words.map((w, i) => (hide.has(i) ? { ...w, text: "" } : w)) });
    }
    setSelection(undefined);
  }, [save, selection]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input:not([type=range]):not([type=checkbox]), select, textarea")) return;
      const step = (n: number) => player.current?.seekTo(Math.max(0, player.current.getCurrentFrame() + n));
      if (e.key === "z" && (e.metaKey || e.ctrlKey)) void undo();
      else if (e.metaKey || e.ctrlKey || e.altKey) return;
      else if (e.key === " ") {
        if ((e.target as HTMLElement).matches("button")) return;
        player.current?.toggle();
      } else if (e.key.toLowerCase() === "s") split();
      else if (e.key === "Backspace" || e.key === "Delete") remove();
      else if (e.key === "ArrowLeft") step(e.shiftKey ? -10 : -1);
      else if (e.key === "ArrowRight") step(e.shiftKey ? 10 : 1);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [undo, split, remove]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const { job } = await api.upload(file, shape);
      for (;;) {
        await new Promise((r) => setTimeout(r, 500));
        const info = (await api.jobs()).find((j) => j.id === job);
        if (info?.status === "failed") throw new Error(info.error);
        if (!info || info.status === "done") break;
      }
      const newest = (await api.projects())[0];
      if (newest) location.hash = newest.id;
    } catch (e) {
      fail(e);
    } finally {
      setUploading(false);
    }
  };

  const active = jobs.find((j) => j.status === "running") ?? jobs.find((j) => j.status === "queued");
  const last = active ? undefined : jobs[0];
  const run = (action: "silence" | "transcribe" | "render") => {
    setError("");
    if (action === "transcribe" && plan?.words.length && !confirm("Make captions again? This replaces the words you've fixed.")) return;
    if (plan) api.run(plan.id, action).catch(fail);
  };

  const inputProps = useMemo(() => plan && { plan, clipUrl: `/media/${plan.id}/source.mp4` }, [plan]);
  const rendered = last?.status === "done" ? /([a-z0-9-]+-v\d+\.mp4) \(/.exec(last.result ?? "")?.[1] : undefined;

  const importer = (
    <>
      <select aria-label="Shape for new video" value={shape} onChange={(e) => setShape(e.target.value)}>
        <option value="vertical">Vertical 9:16</option>
        <option value="square">Square 1:1</option>
        <option value="horizontal">Wide 16:9</option>
      </select>
      <label className={`button ${plan ? "" : "primary"}`} aria-disabled={uploading}>
        {uploading ? "Importing…" : "Import clip"}
        <input type="file" accept="video/*,.mov,.mkv" hidden disabled={uploading} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
    </>
  );

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!uploading) void upload(e.dataTransfer.files[0]); }}>
      <header>
        {plan && projects && (
          <select className="project" aria-label="Project" value={plan.id} onChange={(e) => (location.hash = e.target.value)}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {plan && importer}
        <div className="status" role="status">
          {error ? <span className="error">{error} <button className="link" onClick={() => setError("")}>Dismiss</button></span>
            : active ? <><progress value={active.progress || undefined} /> {active.label}{active.status === "queued" ? " (waiting)" : ""}</>
            : last?.status === "failed" ? <span className="error">{last.label} failed: {last.error}</span>
            : rendered && plan ? <a href={`/media/${plan.id}/${rendered}`} download={rendered}>Download {rendered}</a>
            : last?.result?.split("\n")[0]?.slice(0, 90)}
        </div>
        {plan && (
          <>
            <button onClick={() => run("silence")} disabled={!!active}>Cut silence</button>
            <button onClick={() => run("transcribe")} disabled={!!active}>Make captions</button>
            <button className="primary" onClick={() => run("render")} disabled={!!active}>Export</button>
          </>
        )}
      </header>

      {plan && inputProps ? (
        <>
          <main>
            <div className="stage">
              <Player
                ref={player}
                component={Reel}
                inputProps={inputProps}
                durationInFrames={Math.max(1, outputFrames(plan))}
                fps={plan.fps}
                compositionWidth={plan.width}
                compositionHeight={plan.height}
                style={{ height: "100%", maxWidth: "100%", aspectRatio: `${plan.width} / ${plan.height}` }}
                clickToPlay
                acknowledgeRemotionLicense
              />
            </div>
            <Inspector plan={plan} selection={selection} save={save} />
          </main>
          <Timeline plan={plan} player={player} selection={selection} select={setSelection} preview={setPlan} save={save} busy={busy} split={split} remove={remove} undo={undo} />
        </>
      ) : projects && !projects.length ? (
        <div className="welcome">
          <h1>Drop a clip here</h1>
          <p>Or pick one from your Mac. You can also ask Claude to import it. Your original file is never changed.</p>
          <div className="row">{importer}</div>
        </div>
      ) : null}
    </div>
  );
};

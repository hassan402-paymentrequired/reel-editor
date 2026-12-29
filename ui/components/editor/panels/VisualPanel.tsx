import { SOUNDS, type Sound, type Visual, type VisualContent } from "@engine/plan";
import { ScenePanel } from "@/components/editor/panels/ScenePanel";
import { Button } from "@/components/general/Button";
import { ChoiceField, TextField } from "@/components/general/Fields";
import { useEditorContext } from "@/hooks/useEditor";

const ContentFields = ({ content: c, change }: { content: VisualContent; change: (c: VisualContent) => void }) => {
  switch (c.type) {
    case "headline":
      return <TextField label="Words" rows={2} value={c.text} commit={(text) => change({ ...c, text })} />;
    case "number":
      return <><TextField label="Number" value={c.value} commit={(value) => change({ ...c, value })} /><TextField label="What it counts" rows={2} value={c.label} commit={(label) => change({ ...c, label })} /></>;
    case "quote":
      return (
        <>
          <TextField label="Who said it" value={c.author} commit={(author) => change({ ...c, author })} />
          <TextField label="Where" value={c.source} commit={(source) => change({ ...c, source })} />
          <TextField label="What they said" rows={4} value={c.text} commit={(text) => change({ ...c, text })} />
          <TextField label="Words to mark" value={c.highlight} commit={(highlight) => change({ ...c, highlight })} />
          {c.highlight && !c.text.toLowerCase().includes(c.highlight.toLowerCase()) && <p className="text-destructive">These words aren't in the quote, so nothing gets marked.</p>}
        </>
      );
    case "code":
      return (
        <>
          <TextField label="File name" value={c.title} commit={(title) => change({ ...c, title })} />
          <TextField label="Code" rows={7} code value={c.code} commit={(code) => change({ ...c, code })} />
          <TextField label="Lines to point at, such as 2, 3" value={c.highlightLines.join(", ")} commit={(t) => change({ ...c, highlightLines: (t.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0) })} />
        </>
      );
    case "list":
      return <><TextField label="Title" value={c.title} commit={(title) => change({ ...c, title })} /><TextField label="Points, one per line" rows={5} value={c.items.join("\n")} commit={(t) => change({ ...c, items: t.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 6) })} /></>;
    case "image":
      return <TextField label="Caption" value={c.caption} commit={(caption) => change({ ...c, caption })} />;
    case "scene":
      return <ScenePanel scene={c} change={change} />;
  }
};

const LABELS: Record<Sound, string> = { none: "Silent", pop: "Pop", click: "Click", whoosh: "Whoosh", thud: "Thud", chime: "Chime" };

export const VisualPanel = ({ visual }: { visual: Visual }) => {
  const { plan, changeVisual, remove } = useEditorContext();
  return (
    <>
      <ContentFields content={visual.content} change={(content) => changeVisual(visual.id, { content })} />
      <ChoiceField label="Where it goes" value={visual.placement} options={[{ value: "share", label: "Beside you" }, { value: "over", label: "Over the video" }, { value: "full", label: "Full screen" }]} commit={(placement) => changeVisual(visual.id, { placement })} />
      <ChoiceField
        label="Sound"
        value={visual.sound}
        options={SOUNDS.map((value) => ({ value, label: LABELS[value] }))}
        commit={(sound) => {
          if (sound !== "none") void new Audio(`/media/${plan.id}/sounds/${sound}.wav`).play().catch(() => undefined);
          changeVisual(visual.id, { sound });
        }}
      />
      <Button variant="secondary" className="text-cut" onClick={remove}>Take it off screen</Button>
    </>
  );
};

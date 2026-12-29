import type { VisualContent } from "@engine/plan";
import type { Layer } from "@engine/scene";
import { Eye, EyeOff } from "lucide-react";
import { Field, TextField } from "@/components/general/Fields";
import { cn } from "@/lib/utils";

type Scene = Extract<VisualContent, { type: "scene" }>;
type RowProps = { layer: Layer; change: (layer: Layer) => void };

const LayerRow = ({ layer, change }: RowProps) => {
  const { shape, hidden, name } = layer;
  const Icon = hidden ? EyeOff : Eye;
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("truncate font-semibold", hidden && "text-muted-foreground")}>{name}</span>
        <button type="button" aria-label={`${hidden ? "Show" : "Hide"} ${name}`} onClick={() => change({ ...layer, hidden: !hidden })} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
          <Icon className="size-4" strokeWidth={2.2} />
        </button>
      </div>
      {shape.type === "text" && !hidden && <TextField hideLabel label={`Words in ${name}`} rows={1} value={shape.text} commit={(text) => change({ ...layer, shape: { ...shape, text } })} />}
    </li>
  );
};

/** What's in a scene, front layer first, as it looks on screen. */
export const ScenePanel = ({ scene, change }: { scene: Scene; change: (scene: Scene) => void }) => (
  <>
    <TextField label="Name" value={scene.title} commit={(title) => change({ ...scene, title })} />
    <Field label="Layers, front first">
      <ul className="flex flex-col gap-3">
        {[...scene.layers].reverse().map((l) => <LayerRow key={l.id} layer={l} change={(next) => change({ ...scene, layers: scene.layers.map((x) => (x.id === l.id ? next : x)) })} />)}
      </ul>
    </Field>
  </>
);

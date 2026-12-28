import type { Look } from "@engine/plan";
import { ColourField, Field } from "@/components/general/Fields";
import { useEditorContext } from "@/hooks/useEditor";
import { cn } from "@/lib/utils";

const SETS: (Look & { name: string })[] = [
  { name: "Night", background: "#0D1117", ink: "#FFFFFF", accent: "#FFC931" },
  { name: "Violet", background: "#17133A", ink: "#FFFFFF", accent: "#A99BFF" },
  { name: "Paper", background: "#EEF1EE", ink: "#17211F", accent: "#C8321D" },
  { name: "Leaf", background: "#0E2A20", ink: "#F1FFF7", accent: "#5BE39B" },
  { name: "Cobalt", background: "#2338B8", ink: "#FFFFFF", accent: "#FFC931" },
  { name: "Clay", background: "#4A1D18", ink: "#FFF3EC", accent: "#FF9E7A" },
];

export const ColourPanel = () => {
  const { plan: { look }, save } = useEditorContext();
  return (
    <>
      <p className="text-muted-foreground">For everything you show on screen, and the space around your card.</p>
      <Field label="Sets">
        <div className="grid grid-cols-3 gap-2">
          {SETS.map(({ name, ...set }) => {
            const on = set.background === look.background && set.ink === look.ink && set.accent === look.accent;
            return (
              <button key={name} type="button" aria-pressed={on} onClick={() => save({ look: set })} className={cn("flex h-16 flex-col justify-end rounded-xl p-2 text-left font-wide text-[13px] font-bold", on && "ring-2 ring-foreground ring-offset-2 ring-offset-card")} style={{ background: set.background, color: set.ink }}>
                <i className="mb-auto h-1.5 w-5 rounded-full" style={{ background: set.accent }} />{name}
              </button>
            );
          })}
        </div>
      </Field>
      <ColourField label="Background" value={look.background} commit={(background) => save({ look: { background } })} />
      <ColourField label="Text" value={look.ink} commit={(ink) => save({ look: { ink } })} />
      <ColourField label="Accent" value={look.accent} commit={(accent) => save({ look: { accent } })} />
    </>
  );
};

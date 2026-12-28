import { SliderField } from "@/components/general/Fields";
import { Button } from "@/components/general/Button";
import { useEditorContext } from "@/hooks/useEditor";

export const ClipPanel = ({ index }: { index: number }) => {
  const { plan, save, remove } = useEditorContext();
  const clip = plan.clips[index];
  return (
    <>
      <p className="text-muted-foreground">{(clip.end - clip.start).toFixed(1)} seconds long, from {clip.start.toFixed(1)} to {clip.end.toFixed(1)} in your original.</p>
      <SliderField label="Zoom" value={clip.zoom ?? 1} min={1} max={2} step={0.01} format={(n) => `${n.toFixed(2)}x`} commit={(zoom) => save({ clips: plan.clips.map((c, i) => (i === index ? { ...c, zoom } : c)) })} />
      <Button variant="secondary" className="text-cut" onClick={remove}>Cut this clip</Button>
    </>
  );
};

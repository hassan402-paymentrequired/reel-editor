import { ColourField, SliderField, SwitchField } from "@/components/general/Fields";
import { useEditorContext } from "@/hooks/useEditor";

export const CaptionPanel = () => {
  const { plan: { captions: c }, save } = useEditorContext();
  const set = (captions: Partial<typeof c>) => save({ captions });
  return (
    <>
      <SwitchField label="Show captions" value={c.enabled} commit={(enabled) => set({ enabled })} />
      <SwitchField label="Stretch words as you say them" value={c.stretch} commit={(stretch) => set({ stretch })} />
      <SwitchField label="All capitals" value={c.uppercase} commit={(uppercase) => set({ uppercase })} />
      <SliderField label="Words at once" value={c.wordsPerCaption} min={1} max={8} commit={(wordsPerCaption) => set({ wordsPerCaption })} />
      <SliderField label="Size" value={c.fontSize} min={24} max={220} commit={(fontSize) => set({ fontSize })} />
      <SliderField label="Height on screen" value={100 - c.positionPercent} min={5} max={95} format={(n) => `${n}%`} commit={(n) => set({ positionPercent: 100 - n })} />
      <ColourField label="Words" value={c.color} commit={(color) => set({ color })} />
      <ColourField label="Word being said" value={c.highlightColor} commit={(highlightColor) => set({ highlightColor })} />
    </>
  );
};

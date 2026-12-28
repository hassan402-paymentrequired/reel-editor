import { useState } from "react";
import { Dropzone } from "@/components/custom/blocks/UploadBlock";
import { Button } from "@/components/general/Button";
import { SliderField } from "@/components/general/Fields";
import { useEditorContext } from "@/hooks/useEditor";
import { editorService } from "@/services/editor";

export const MusicPanel = () => {
  const { plan, save } = useEditorContext();
  const [error, setError] = useState("");
  const add = async (picked?: File) => {
    if (!picked) return;
    setError("");
    try {
      const { file } = await editorService.addFile(plan.id, picked, "music");
      save({ music: { file, name: picked.name.replace(/\.\w+$/, ""), volume: plan.music?.volume ?? 0.14 } });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      {plan.music ? (
        <>
          <p className="truncate text-base font-semibold">{plan.music.name}</p>
          <SliderField label="Volume" value={Math.round(plan.music.volume * 100)} min={0} max={100} format={(n) => `${n}%`} commit={(n) => save({ music: { ...plan.music!, volume: n / 100 } })} />
          <p className="text-muted-foreground">It repeats if it's shorter than your video, and fades out at the end.</p>
          <Button variant="secondary" onClick={() => save({ music: null })}>Remove music</Button>
        </>
      ) : <Dropzone variant="inline" accept="audio/*" multiple={false} showFiles={false} heading="Add a song" hint="MP3, M4A or WAV" onFilesDrop={(f) => void add(f[0])} />}
      {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
    </>
  );
};

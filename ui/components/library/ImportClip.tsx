import { Dropzone } from "@/components/custom/blocks/UploadBlock";
import { ToggleGroup, ToggleGroupItem } from "@/components/custom/blocks/ToggleGroupBlock";
import { StretchProgress } from "@/components/general/StretchProgress";
import type { Shape } from "@/services/editor";

type Props = { shape: Shape; setShape: (s: Shape) => void; importClip: (file?: File) => void; importing?: string; progress: number };
const SHAPES: { value: Shape; label: string; box: string }[] = [
  { value: "vertical", label: "Vertical", box: "h-4 w-2.5" },
  { value: "square", label: "Square", box: "size-3.5" },
  { value: "horizontal", label: "Wide", box: "h-2.5 w-4" },
];

export const ImportClip = ({ shape, setShape, importClip, importing, progress }: Props) => (
  <section aria-label="Add a video" className="flex flex-col gap-4">
    {importing ? (
      <div className="flex min-h-56 flex-col justify-center gap-3 rounded-3xl bg-card px-8 py-10">
        <StretchProgress word="Importing" value={progress} className="text-6xl" />
        <p className="text-muted-foreground">{importing}. Your original file isn't changed.</p>
      </div>
    ) : (
      <Dropzone variant="tray" accept="video/*,.mov,.mkv" multiple={false} showFiles={false} heading="Drop a clip of you talking" hint="MOV or MP4, straight from your phone" onFilesDrop={(files) => importClip(files[0])} />
    )}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <ToggleGroup aria-label="Shape of the finished video" size="md" value={shape} onValueChange={(v) => v && setShape(v as Shape)}>
        {SHAPES.map((s) => (
          <ToggleGroupItem key={s.value} value={s.value}><span className="flex items-center gap-2"><i className={`${s.box} rounded-[3px] border-2 border-current`} />{s.label}</span></ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="text-muted-foreground">Or tell Claude which file to import.</p>
    </div>
  </section>
);

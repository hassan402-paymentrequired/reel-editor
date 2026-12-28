import { TextField } from "@/components/general/Fields";
import { useEditorContext } from "@/hooks/useEditor";

const MOST = 12;

export const WordsPanel = ({ words }: { words: number[] }) => {
  const { plan, save } = useEditorContext();
  return (
    <>
      <p className="text-muted-foreground">Changes the caption, not the sound. Clear a word to hide it from the captions.</p>
      <div className="grid grid-cols-2 gap-2">
        {words.slice(0, MOST).map((i) => (
          <TextField key={i} hideLabel label={`Word ${i + 1}`} value={plan.words[i]?.text ?? ""} commit={(text) => save({ words: plan.words.map((w, n) => (n === i ? { ...w, text } : w)) })} />
        ))}
      </div>
      {words.length > MOST && <p className="text-muted-foreground">Pick {MOST} words or fewer to see them all.</p>}
    </>
  );
};

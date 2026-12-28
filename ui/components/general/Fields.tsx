import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ColorPicker } from "@/components/custom/color-picker";
import { RangeSlider } from "@/components/custom/blocks/RangeSliderBlock";
import { ToggleGroup, ToggleGroupItem } from "@/components/custom/blocks/ToggleGroupBlock";
import { cn } from "@/lib/utils";

const BOX = "w-full rounded-xl bg-background px-3 py-2 text-[15px] leading-snug outline-offset-0 placeholder:text-muted-foreground";

/** Keeps what you type to itself and saves once, when you finish. That makes each edit one undo step. */
function useDraft<T>(value: T, commit: (value: T) => void) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return { draft, setDraft, done: () => draft !== value && commit(draft) };
}

export const Field = ({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={htmlFor} className="text-[13px] font-semibold text-muted-foreground">{label}</label>
    {children}
  </div>
);

type TextProps = { label: string; value: string; commit: (text: string) => void; rows?: number; code?: boolean; hideLabel?: boolean };
export const TextField = ({ label, value, commit, rows, code, hideLabel }: TextProps) => {
  const id = useId();
  const { draft, setDraft, done } = useDraft(value, (t) => commit(code ? t : t.trim().normalize("NFC")));
  const box = rows ? (
    <textarea id={id} aria-label={label} rows={rows} value={draft} spellCheck={!code} onChange={(e) => setDraft(e.target.value)} onBlur={done} className={cn(BOX, "resize-y", code && "font-mono text-[13px]")} />
  ) : (
    <input id={id} aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={BOX} />
  );
  return hideLabel ? box : <Field label={label} htmlFor={id}>{box}</Field>;
};

type SliderProps = { label: string; value: number; min: number; max: number; step?: number; commit: (n: number) => void; format?: (n: number) => string };
export const SliderField = ({ label, value, min, max, step = 1, commit, format = String }: SliderProps) => {
  const { draft, setDraft, done } = useDraft(value, commit);
  return (
    <div onPointerUp={done} onKeyUp={done} onBlur={done}>
      <div className="flex justify-between text-[13px] font-semibold"><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{format(draft)}</span></div>
      <RangeSlider variant="pill" label={label} value={draft} min={min} max={max} step={step} format={format} onValueChange={(v) => setDraft(v as number)} />
    </div>
  );
};

export const ChoiceField = <T extends string>({ label, value, options, commit }: { label: string; value: T; options: { value: T; label: string }[]; commit: (value: T) => void }) => (
  <Field label={label}>
    <ToggleGroup aria-label={label} size="sm" variant={options.length > 3 ? "chips" : "segmented"} intro={false} value={value} onValueChange={(v) => v && commit(v as T)} className={options.length > 3 ? "flex-wrap" : ""}>
      {options.map((o) => <ToggleGroupItem key={o.value} value={o.value}>{o.label}</ToggleGroupItem>)}
    </ToggleGroup>
  </Field>
);

export const SwitchField = ({ label, value, commit }: { label: string; value: boolean; commit: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={value} onClick={() => commit(!value)} className="flex w-full items-center justify-between rounded-lg py-0.5 text-left font-semibold">
    {label}
    <span className={cn("flex h-6 w-10 items-center rounded-full p-0.5 transition-colors", value ? "bg-primary" : "bg-muted")}>
      <span className={cn("size-5 rounded-full transition-transform", value ? "translate-x-4 bg-now" : "bg-card")} />
    </span>
  </button>
);

export const ColourField = ({ label, value, commit }: { label: string; value: string; commit: (hex: string) => void }) => {
  const timer = useRef<number>(undefined);
  return (
    <ColorPicker
      label={label}
      value={value}
      format="hex"
      onChange={(next) => {
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => /^#[0-9a-f]{6}/i.test(next) && next.slice(0, 7) !== value && commit(next.slice(0, 7)), 350);
      }}
    />
  );
};

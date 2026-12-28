/** The word itself is the progress bar: it widens from narrow to wide as the work gets done. */
export const StretchProgress = ({ word, value, className }: { word: string; value: number; className?: string }) => (
  <div role="progressbar" aria-label={word} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} className={className}>
    <span className="font-wide font-extrabold leading-none tracking-tight transition-[font-stretch] duration-500 ease-out" style={{ fontStretch: `${50 + value * 100}%` }}>{word}</span>
    <span className="ml-3 align-baseline text-base tabular-nums text-muted-foreground">{Math.round(value * 100)}%</span>
  </div>
);

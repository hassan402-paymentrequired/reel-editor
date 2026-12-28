import { Button } from "@/components/general/Button";
import { cn } from "@/lib/utils";

export const ErrorNote = ({ message, retry, label = "Try again", page }: { message: string; retry: () => void; label?: string; page?: boolean }) => (
  <div role="alert" className={cn("flex items-center gap-4 rounded-2xl bg-card px-5 py-4", page && "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2")}>
    <p className="font-medium text-destructive">{message}</p>
    <Button variant="secondary" size="sm" onClick={retry}>{label}</Button>
  </div>
);

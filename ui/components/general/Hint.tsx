import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/custom/blocks/TooltipBlock";

export const Hint = ({ label, keys, side = "bottom", children }: { label: string; keys?: string[]; side?: "top" | "bottom" | "left" | "right"; children: ReactNode }) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent side={side} variant="inverted" shortcut={keys}>{label}</TooltipContent>
  </Tooltip>
);

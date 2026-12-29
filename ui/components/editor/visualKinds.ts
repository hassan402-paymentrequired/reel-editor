import type { VisualContent } from "@engine/plan";
import { Code2, Hash, Image, Layers, List, Quote, Type, type LucideIcon } from "lucide-react";

export const VISUAL_KINDS: Record<VisualContent["type"], { label: string; icon: LucideIcon }> = {
  headline: { label: "Headline", icon: Type },
  number: { label: "Number", icon: Hash },
  quote: { label: "Quote", icon: Quote },
  code: { label: "Code", icon: Code2 },
  list: { label: "List", icon: List },
  image: { label: "Picture", icon: Image },
  scene: { label: "Scene", icon: Layers },
};

export const visualTitle = (c: VisualContent) =>
  (c.type === "headline" || c.type === "quote" ? c.text : c.type === "number" ? `${c.value} ${c.label}` : c.type === "image" ? c.caption : c.title) || VISUAL_KINDS[c.type].label;

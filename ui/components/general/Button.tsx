import type { ButtonHTMLAttributes } from "react";
import { Button as AvaraButton } from "@/components/custom/ui/button";
import { cn } from "@/lib/utils";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "secondary" | "ghost" | "outline" | "destructive"; size?: "sm" | "default" | "lg" | "icon" };

/** Avara's button with this editor's rounder corners and press. */
export const Button = ({ className, type = "button", ...props }: Props) => <AvaraButton type={type} className={cn("rounded-full font-semibold active:scale-[0.97]", className)} {...props} />;

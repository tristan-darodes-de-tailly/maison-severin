import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Surface de contenu de l'espace salon et des récapitulatifs. */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-lg bg-paper p-5 ring-1 ring-line sm:p-6", className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("text-lg font-semibold tracking-tight", className)} {...props} />;
}

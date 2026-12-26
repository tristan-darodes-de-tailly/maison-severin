import { cn } from "@/lib/cn";

/** Bloc d'attente. Lui donner la taille du contenu à venir pour éviter les sauts. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-shimmer rounded-md bg-sunken", className)} />;
}

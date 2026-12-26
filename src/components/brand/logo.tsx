import { cn } from "@/lib/cn";

/**
 * Emblème : un peigne dont les dents suivent l'agenda. Même motif que la
 * réglette des disponibilités de l'accueil.
 */
export function CombMark({ className }: { className?: string }) {
  const teeth = [15, 20, 12, 20, 9, 17];
  return (
    <svg aria-hidden viewBox="0 0 27 24" className={cn("h-6 w-auto fill-current", className)}>
      <rect width="27" height="3.5" rx="1" />
      {teeth.map((height, index) => (
        <rect key={index} x={index * 4.8} y="2" width="3" height={height + 2} rx="1" />
      ))}
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <CombMark className="h-[1.1em] text-vermilion" />
      <span className="font-brand">Maison Séverin</span>
    </span>
  );
}

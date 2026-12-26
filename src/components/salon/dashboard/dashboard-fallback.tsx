import { Skeleton } from "../../ui/skeleton";

export function TodayFallback() {
  return (
    <div role="status" className="grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.7fr_1fr]">
      <span className="sr-only">Chargement de la journée…</span>
      <Skeleton className="h-80 rounded-lg" />
      <Skeleton className="h-80 rounded-lg" />
    </div>
  );
}

export function PeriodFallback() {
  return (
    <div role="status">
      <span className="sr-only">Calcul des chiffres…</span>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-11 w-72" />
      </div>
      <div className="grid gap-px overflow-hidden rounded-lg sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((tile) => (
          <Skeleton key={tile} className="h-40 rounded-none" />
        ))}
      </div>
      <div className="mt-5 grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr]">
        {[0, 1, 2].map((card) => (
          <Skeleton key={card} className="h-96 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

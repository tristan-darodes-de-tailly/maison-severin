import { Skeleton } from "../../ui/skeleton";

const BLOCKS = [
  [8, 96, 150],
  [40, 200],
  [0, 72, 230],
  [112, 176],
];

/** Silhouette de l'agenda : l'écran ne saute pas quand il arrive. */
export function AgendaFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement de l’agenda…</span>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          <Skeleton className="size-11" />
          <Skeleton className="size-11" />
          <Skeleton className="h-11 w-28" />
          <Skeleton className="ml-3 h-11 w-52 max-md:hidden" />
        </div>
        <Skeleton className="h-11 w-80 max-md:hidden" />
      </div>
      <div className="overflow-hidden rounded-lg bg-paper ring-1 ring-line">
        <div className="flex h-16 items-center gap-6 border-b border-line-strong pr-4 pl-17">
          {BLOCKS.map((_, index) => (
            <Skeleton key={index} className="h-9 flex-1" />
          ))}
        </div>
        <div className="flex h-[30rem] gap-2 pr-1 pl-13">
          {BLOCKS.map((blocks, index) => (
            <div key={index} className="relative flex-1 border-l border-line">
              {blocks.map((top) => (
                <div key={top} className="absolute inset-x-1" style={{ top }}>
                  <Skeleton className="h-15 rounded-t-none" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

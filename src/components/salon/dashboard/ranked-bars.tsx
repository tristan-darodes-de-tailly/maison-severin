import type { ReactNode } from "react";

export interface RankedBar {
  key: string;
  name: string;
  value: number;
  /** Valeur au bout de la barre. */
  label: ReactNode;
  /** Précision, à la suite du nom. */
  detail?: string;
}

/** Barres horizontales classées, une seule teinte : la longueur dit tout. */
export function RankedBars({ bars, name }: { bars: RankedBar[]; name: string }) {
  const peak = Math.max(1, ...bars.map(({ value }) => value));
  return (
    <ol aria-label={name} className="grid gap-3.5">
      {bars.map((bar) => (
        <li key={bar.key}>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="min-w-0 truncate font-medium">
              {bar.name}
              {bar.detail && <span className="font-normal text-muted"> {bar.detail}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{bar.label}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-2.5">
            <div
              className="h-full min-w-1 rounded-r-xs bg-ink"
              style={{ width: `${(bar.value / peak) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

export interface Trend {
  /** Écart signé, déjà mis en forme : « +12 % ». */
  label: string;
  direction: "up" | "down" | "flat";
  /** Vrai si l'écart est une bonne nouvelle. */
  isGood: boolean;
}

const ICONS = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };

export function FigureTile({
  label,
  value,
  trend,
  children,
}: {
  label: string;
  value: string;
  trend: Trend | null;
  /** Précision sous le chiffre. */
  children?: ReactNode;
}) {
  const Icon = trend && ICONS[trend.direction];
  return (
    <div className="bg-paper p-5">
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd className="mt-1">
        <span className="block text-[2.125rem] leading-tight font-semibold tracking-tight">{value}</span>
        {trend && Icon && (
          <span
            className={cn(
              "mt-1 inline-flex items-center gap-1 text-sm font-semibold",
              trend.direction === "flat" ? "text-muted" : trend.isGood ? "text-completed" : "text-danger",
            )}
          >
            <Icon aria-hidden className="size-4" />
            {trend.label}
          </span>
        )}
        {children && <span className="mt-1 block text-sm text-muted">{children}</span>}
      </dd>
    </div>
  );
}

const rounded = (value: number, digits = 0) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: digits, signDisplay: "exceptZero" });

function trendOf(gap: number, label: string, isHigherBetter: boolean): Trend {
  if (gap === 0) return { label: "stable", direction: "flat", isGood: true };
  return { label, direction: gap > 0 ? "up" : "down", isGood: gap > 0 === isHigherBetter };
}

/** Écart relatif, en pour cent entiers. `null` sans point de comparaison. */
export function relativeTrend(current: number, previous: number | undefined): Trend | null {
  if (!previous) return null;
  const gap = Math.round(((current - previous) / previous) * 100);
  return trendOf(gap, `${rounded(gap)}\u00a0%`, true);
}

/** Écart entre deux taux, en points. */
export function pointsTrend(
  current: number | null,
  previous: number | null | undefined,
  isHigherBetter: boolean,
): Trend | null {
  if (current === null || previous === null || previous === undefined) return null;
  const gap = Math.round(current * 100) - Math.round(previous * 100);
  return trendOf(gap, `${rounded(gap)}\u00a0pt${Math.abs(gap) > 1 ? "s" : ""}`, isHigherBetter);
}

export function countTrend(current: number, previous: number | undefined): Trend | null {
  if (previous === undefined) return null;
  const gap = current - previous;
  return trendOf(gap, rounded(gap), true);
}

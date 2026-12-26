import Link from "next/link";
import { cn } from "@/lib/cn";
import { agendaHref } from "@/lib/agenda-link";
import { formatLocalDateShort, formatPrice } from "@/lib/format";
import type { WeekActivity } from "@/server/salon/stats";
import { ChartTable } from "./chart-table";

const PLOT_HEIGHT = 168;
/** Au téléphone, les semaines les plus anciennes ne sont que dans le tableau. */
const NARROW_WEEKS = 6;
const weekOf = (monday: string) => formatLocalDateShort(monday).replace(/^\S+\s/, "");
const nameOf = (week: WeekActivity) =>
  week.isCurrent ? "Cette semaine" : `Semaine du ${weekOf(week.monday)}`;

/** Rendez-vous par semaine ; chaque colonne ouvre la semaine dans l'agenda. */
export function WeeklyChart({ weeks }: { weeks: WeekActivity[] }) {
  const peak = Math.max(1, ...weeks.map(({ past, upcoming }) => past + upcoming));
  const heightOf = (count: number) => (count / peak) * PLOT_HEIGHT;
  const isOld = (index: number) => index < weeks.length - NARROW_WEEKS;
  return (
    <>
      <ul aria-label="Légende" className="flex gap-5 text-sm text-soft">
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-xs bg-vermilion" />
          Passés
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-xs bg-line-strong" />À venir
        </li>
      </ul>
      <div className="-mx-1 mt-4 overflow-x-auto px-1">
        <ol className="flex sm:min-w-[34rem] border-b border-line-strong">
          {weeks.map((week, index) => {
            const total = week.past + week.upcoming;
            return (
              <li key={week.monday} className={cn("relative min-w-0 flex-1", isOld(index) && "max-sm:hidden")}>
                <Link
                  href={agendaHref({ mode: "week", date: week.monday, stylist: "tous" })}
                  aria-label={`${total} rendez-vous, ${nameOf(week).toLowerCase()} : ${week.past} passés, ${week.upcoming} à venir, ${formatPrice(week.revenueCents)} encaissés`}
                  className="group flex flex-col items-center justify-end rounded-t-sm hover:bg-canvas focus-visible:-outline-offset-2"
                  style={{ height: PLOT_HEIGHT + 28 }}
                >
                  <span className="mb-1 text-sm font-semibold tabular-nums">{total}</span>
                  <span className="flex w-6 flex-col gap-0.5 overflow-hidden rounded-t-xs">
                    {week.upcoming > 0 && (
                      <span className="bg-line-strong" style={{ height: heightOf(week.upcoming) }} />
                    )}
                    {week.past > 0 && (
                      <span
                        className="bg-vermilion group-hover:bg-vermilion-bright"
                        style={{ height: heightOf(week.past) }}
                      />
                    )}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute bottom-full z-10 -mb-6 hidden w-max rounded-md bg-ink px-3 py-2 text-left text-sm text-paper shadow-overlay group-hover:block group-focus-visible:block",
                      index < 2 ? "left-0" : index > weeks.length - 3 && "right-0",
                    )}
                  >
                    <strong className="block font-semibold">{total} rendez-vous</strong>
                    <span className="block text-paper/75">{nameOf(week)}</span>
                    {week.revenueCents > 0 && (
                      <span className="block text-paper/75">{formatPrice(week.revenueCents)} encaissés</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        <ol aria-hidden className="mt-1.5 flex sm:min-w-[34rem] text-center text-xs text-muted">
          {weeks.map((week, index) => (
            <li
              key={week.monday}
              className={cn(
                "min-w-0 flex-1",
                week.isCurrent && "font-semibold text-ink",
                isOld(index) && "max-sm:hidden",
              )}
            >
              {week.isCurrent ? "cette sem." : weekOf(week.monday)}
            </li>
          ))}
        </ol>
      </div>
      <ChartTable
        caption="Rendez-vous et chiffre d’affaires par semaine"
        columns={["Semaine du", "Passés", "À venir", "Encaissé"]}
        rows={weeks.map((week) => ({
          key: week.monday,
          cells: [weekOf(week.monday), week.past, week.upcoming, formatPrice(week.revenueCents)],
        }))}
      />
    </>
  );
}

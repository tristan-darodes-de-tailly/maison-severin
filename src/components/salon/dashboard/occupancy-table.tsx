import { cn } from "@/lib/cn";
import { weekdayName } from "@/lib/format";
import type { PeriodReport } from "@/server/salon/stats";

/** Une seule teinte, du plus pâle au plus franc. Le texte y reste noir. */
const STEPS = [
  { from: 0, className: "bg-vermilion/8" },
  { from: 0.4, className: "bg-vermilion/22" },
  { from: 0.55, className: "bg-vermilion/40" },
  { from: 0.7, className: "bg-vermilion/62" },
  { from: 0.85, className: "bg-vermilion" },
];
const stepOf = (rate: number) => STEPS.findLast(({ from }) => rate >= from)!.className;
const percent = (rate: number | null) => (rate === null ? "" : `${Math.round(rate * 100)}\u00a0%`);

/** Taux de remplissage par jour et par coiffeur : la carte est déjà un tableau. */
export function OccupancyTable({ occupancy }: { occupancy: PeriodReport["occupancy"] }) {
  const { weekdays, rows, totals } = occupancy;
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[17rem] table-fixed border-separate border-spacing-0.5 text-sm tabular-nums max-sm:text-xs">
        <caption className="sr-only">Part du temps de travail réservée</caption>
        <colgroup>
          <col className="w-18 max-sm:w-13" />
        </colgroup>
        <thead>
          <tr className="text-muted">
            <td />
            {weekdays.map((weekday) => (
              <th key={weekday} scope="col" className="pb-1 font-medium">
                <abbr title={weekdayName(weekday)} className="no-underline">
                  {weekdayName(weekday).slice(0, 3)}.
                </abbr>
              </th>
            ))}
            <th scope="col" className="pb-1 font-medium">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.stylistId}>
              <th scope="row" className="truncate text-left font-medium">
                {row.firstName}
              </th>
              {row.cells.map((rate, index) => (
                <td
                  key={weekdays[index]}
                  className={cn(
                    "h-14 rounded-sm text-center",
                    rate === null ? "hatched bg-canvas" : stepOf(rate),
                  )}
                >
                  {rate === null ? <span className="sr-only">Ne travaille pas</span> : percent(rate)}
                </td>
              ))}
              <td className="text-center font-semibold">{percent(row.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" className="h-9 text-left">
              Salon
            </th>
            {totals.map((rate, index) => (
              <td key={weekdays[index]} className="text-center">
                {percent(rate)}
              </td>
            ))}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

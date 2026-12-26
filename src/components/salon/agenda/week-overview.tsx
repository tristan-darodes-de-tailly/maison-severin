"use client";

import { cn } from "@/lib/cn";
import { formatLocalDate, formatWeekdayShort } from "@/lib/format";
import type { LocalDate } from "@/lib/time";
import type { AgendaData } from "@/server/salon/agenda";
import { DayTrack } from "./day-track";
import { hoursOf, loadOf, zonesOf, type AgendaColumn } from "./geometry";

const percent = (rate: number) => `${Math.round(rate * 100)}\u00a0%`;
const plural = (count: number) => `${count}\u00a0rendez-vous`;

/** La semaine de tout le salon : une ligne par coiffeur, un peigne par jour. */
export function WeekOverview({
  data,
  dates,
  onOpenDay,
}: {
  data: AgendaData;
  dates: LocalDate[];
  onOpenDay: (date: LocalDate, stylistId?: string) => void;
}) {
  const hours = hoursOf(data, dates);
  const cells = (stylistId: string) =>
    dates.map((date): AgendaColumn => ({ key: `${stylistId}-${date}`, date, stylistId }));
  const totals = dates.map((date) =>
    data.stylists.reduce(
      (sum, { id }) => sum + loadOf(data, { key: "", date, stylistId: id }).count,
      0,
    ),
  );

  return (
    <div className="overflow-x-auto rounded-lg bg-paper ring-1 ring-line">
      <table className="w-full min-w-[46rem] table-fixed border-collapse">
        <caption className="sr-only">Semaine de l’équipe : rendez-vous et part du temps réservée</caption>
        <colgroup>
          <col className="w-24 xl:w-32" />
        </colgroup>
        <thead>
          <tr>
            <td className="border-b border-line-strong" />
            {dates.map((date, index) => (
              <th
                key={date}
                scope="col"
                className="border-b border-l border-b-line-strong border-l-line p-1 text-left font-normal"
              >
                <button
                  type="button"
                  onClick={() => onOpenDay(date)}
                  aria-label={`${formatLocalDate(date)}, ${plural(totals[index])}, ouvrir la journée`}
                  className="flex w-full items-baseline gap-2 rounded-md px-2.5 py-2.5 hover:bg-canvas"
                >
                  <span
                    className={cn(
                      "text-lg font-semibold",
                      date === data.today && "rounded-sm bg-vermilion px-1.5",
                    )}
                  >
                    {Number(date.slice(8))}
                  </span>
                  <span className="text-sm text-muted">{formatWeekdayShort(date)}</span>
                  <span className="ml-auto text-sm text-muted tabular-nums">{totals[index]}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.stylists.map((stylist) => (
            <tr key={stylist.id}>
              <th
                scope="row"
                className="border-b border-line px-4 text-left align-middle font-semibold"
              >
                {stylist.firstName}
              </th>
              {cells(stylist.id).map((column) => {
                const { count, rate } = loadOf(data, column);
                const reason = zonesOf(data, column, hours).find((zone) => zone.label)?.label;
                const isAway = rate === null && count === 0;
                return (
                  <td key={column.key} className="h-px border-b border-l border-line p-1 align-top">
                    <button
                      type="button"
                      onClick={() => onOpenDay(column.date, stylist.id)}
                      aria-label={`${stylist.firstName}, ${formatLocalDate(column.date)} : ${
                        isAway
                          ? (reason ?? "absent")
                          : `${plural(count)}${rate === null ? "" : `, ${percent(rate)} du temps réservé`}`
                      }`}
                      className={cn(
                        "flex h-full min-h-24 w-full flex-col rounded-md px-2.5 py-3 text-left text-sm transition-colors hover:bg-canvas",
                        isAway && "hatched items-center justify-center bg-canvas/70 text-muted",
                      )}
                    >
                      {isAway ? (
                        <span className="rounded-sm bg-canvas px-1.5 text-center">{reason ?? "Absent"}</span>
                      ) : (
                        <>
                          <DayTrack data={data} column={column} hours={hours} />
                          <span className="mt-auto flex w-full items-baseline justify-between gap-2 pt-3 tabular-nums">
                            <strong className="font-semibold">{count} rdv</strong>
                            {rate !== null && <span className="text-muted">{percent(rate)}</span>}
                          </span>
                        </>
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 text-sm text-muted">
        <Key className="bg-ink">à venir</Key>
        <Key className="bg-line-strong">honoré</Key>
        <Key className="bg-no-show">non honoré</Key>
        <span className="ml-auto max-sm:hidden">Le pourcentage est la part du temps de travail réservée.</span>
      </p>
    </div>
  );
}

function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn("h-3.5 w-1.5 rounded-b-full", className)} />
      {children}
    </span>
  );
}

"use client";

import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { capitalize, formatLocalDate, formatTime } from "@/lib/format";
import { localDateOf, type LocalDate } from "@/lib/time";
import type { AgendaAppointment, AgendaData, AgendaStylist } from "@/server/salon/agenda";
import { lookOf, nameOf } from "./appointment-look";
import { DayTrack } from "./day-track";
import { hoursOf, loadOf, markOf, zonesOf } from "./geometry";

/** La semaine au téléphone : un volet par jour, sans défilement latéral. */
export function WeekList({
  data,
  dates,
  now,
  stylist,
  onOpenDay,
  onOpen,
}: {
  data: AgendaData;
  dates: LocalDate[];
  now: number;
  stylist: AgendaStylist | null;
  onOpenDay: (date: LocalDate) => void;
  onOpen: (appointment: AgendaAppointment) => void;
}) {
  const hours = hoursOf(data, dates);
  return (
    <ol className="grid gap-3">
      {dates.map((date) => {
        const booked = data.appointments.filter(
          (one) =>
            one.status !== "cancelled" &&
            localDateOf(one.start) === date &&
            (!stylist || one.stylistId === stylist.id),
        );
        const team = stylist ? [stylist] : data.stylists;
        const rows = team.map((one) => {
          const column = { key: one.id, date, stylistId: one.id };
          return { one, column, load: loadOf(data, column) };
        });
        const reason = zonesOf(data, rows[0].column, hours).find((zone) => zone.label)?.label;
        const isAway = rows.every(({ load }) => load.rate === null) && booked.length === 0;
        return (
          <li key={date} className="overflow-hidden rounded-lg bg-paper ring-1 ring-line">
            <button
              type="button"
              onClick={() => onOpenDay(date)}
              className="flex w-full items-center gap-2 px-4 py-3 text-left focus-visible:-outline-offset-4"
            >
              <span className="shrink-0 font-semibold">
                {capitalize(formatLocalDate(date))}
                {date === data.today && (
                  <span className="ml-2 rounded-sm bg-vermilion px-1.5 text-sm">aujourd’hui</span>
                )}
              </span>
              <span className="ml-auto min-w-0 truncate text-sm text-muted tabular-nums">
                {isAway ? reason : `${booked.length} rdv`}
              </span>
              <ChevronRight aria-hidden className="size-4.5 shrink-0 text-muted" />
            </button>
            {!isAway && !stylist && (
              <ul className="grid gap-2.5 border-t border-line px-4 pt-3.5 pb-3">
                {rows.map(({ one, column, load }) => (
                  <li key={one.id} className="grid grid-cols-[4rem_1fr_3rem] items-start gap-3 text-sm">
                    <span className="font-medium">{one.firstName}</span>
                    {load.rate === null ? (
                      <span className="h-7 text-muted">Repos</span>
                    ) : (
                      <DayTrack data={data} column={column} hours={hours} />
                    )}
                    <span className="text-right text-muted tabular-nums">{load.count} rdv</span>
                  </li>
                ))}
              </ul>
            )}
            {stylist && booked.length > 0 && (
              <ul className="border-t border-line py-1">
                {booked.map((appointment) => {
                  const look = lookOf(appointment.status, markOf(data, appointment, now));
                  return (
                    <li key={appointment.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(appointment)}
                        className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm focus-visible:-outline-offset-4"
                      >
                        <span className="w-10 font-semibold tabular-nums">
                          {formatTime(appointment.start)}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{nameOf(appointment)}</span>
                        <look.icon aria-hidden className={cn("size-4 shrink-0", look.text)} />
                        <span className="sr-only">{look.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

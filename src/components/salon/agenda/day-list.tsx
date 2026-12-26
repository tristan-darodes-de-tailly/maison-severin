"use client";

import { CircleCheckBig, UserX } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import type { AgendaAppointment, AgendaData, AgendaStylist } from "@/server/salon/agenda";
import { Button } from "../../ui/button";
import { SegmentedButtons } from "../../ui/segmented";
import { lookOf, nameOf, servicesOf } from "./appointment-look";
import { absenceLabel, markOf, workOf } from "./geometry";

/** Agenda au téléphone : la journée en liste, pour consulter et pointer. */
export function DayList({
  data,
  appointments,
  now,
  stylist,
  onSelectStylist,
  onOpen,
  onAttendance,
}: {
  data: AgendaData;
  appointments: AgendaAppointment[];
  now: number;
  /** Coiffeur affiché ; `null` pour toute l'équipe. */
  stylist: AgendaStylist | null;
  onSelectStylist: (stylist: AgendaStylist | null) => void;
  onOpen: (appointment: AgendaAppointment) => void;
  onAttendance: (appointment: AgendaAppointment, status: "completed" | "no_show") => void;
}) {
  const visible = appointments.filter(
    ({ stylistId }) => stylist === null || stylistId === stylist.id,
  );
  const shown = stylist ? [stylist] : data.stylists;
  const nextIndex = visible.findIndex(({ blockedUntil }) => blockedUntil > now);
  const isToday = data.from === data.today;

  return (
    <div>
      <SegmentedButtons
        label="Coiffeur"
        className="flex w-full *:flex-1 *:px-2.5"
        options={[
          { key: "tous", label: "Tous", current: stylist === null, onSelect: () => onSelectStylist(null) },
          ...data.stylists.map((one) => ({
            key: one.id,
            label: one.firstName,
            current: stylist?.id === one.id,
            onSelect: () => onSelectStylist(one),
          })),
        ]}
      />

      <ul className="mt-3 grid gap-1 text-sm text-muted">
        {shown.map((one) => {
          const work = workOf(data, { key: one.id, date: data.from, stylistId: one.id });
          const absences = data.absences.filter(
            ({ stylistId }) => stylistId === one.id || stylistId === null,
          );
          return (
            <li key={one.id} className="tabular-nums">
              {!stylist && <strong className="font-semibold text-ink">{one.firstName} </strong>}
              {work.length > 0
                ? work.map(({ start, end }) => `${formatTime(start)}\u2009–\u2009${formatTime(end)}`).join(", ")
                : (absences[0] && absenceLabel(absences[0])) || "Ne travaille pas ce jour"}
            </li>
          );
        })}
      </ul>

      {visible.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-line-strong p-6 text-muted">
          Aucun rendez-vous ce jour-là.
        </p>
      ) : (
        <ol className="mt-4 overflow-hidden rounded-lg bg-paper ring-1 ring-line">
          {visible.map((appointment, index) => {
            const mark = markOf(data, appointment, now);
            const look = lookOf(appointment.status, mark);
            const isCancelled = appointment.status === "cancelled";
            const owner = data.stylists.find(({ id }) => id === appointment.stylistId);
            const canCheck = appointment.status === "confirmed" && appointment.start <= now;
            return (
              <li key={appointment.id} className="relative border-b border-line last:border-b-0">
                {isToday && index === nextIndex && index > 0 && (
                  <span aria-hidden className="absolute inset-x-0 -top-px h-0.5 bg-vermilion" />
                )}
                <button
                  type="button"
                  onClick={() => onOpen(appointment)}
                  className="grid w-full grid-cols-[3rem_1fr_auto] items-start gap-x-3 px-4 py-3.5 text-left focus-visible:-outline-offset-4"
                >
                  <span className={cn("font-semibold tabular-nums", isCancelled && "text-muted")}>
                    {formatTime(appointment.start)}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block truncate font-semibold",
                        isCancelled && "font-normal text-muted line-through",
                      )}
                    >
                      {nameOf(appointment)}
                    </span>
                    <span className="block text-sm text-muted">
                      {servicesOf(appointment)}
                      {!stylist && `, ${owner?.firstName}`}
                    </span>
                  </span>
                  <span
                    className={cn("flex items-center gap-1 text-sm font-semibold", look.text)}
                  >
                    <look.icon aria-hidden className="size-4" />
                    {look.label}
                  </span>
                </button>
                {canCheck && (
                  <div className="flex gap-2 px-4 pb-4 pl-19">
                    <Button
                      variant="solid"
                      className="flex-1 px-2"
                      onClick={() => onAttendance(appointment, "completed")}
                      aria-label={`Honoré : ${nameOf(appointment)}`}
                    >
                      <CircleCheckBig aria-hidden />
                      Honoré
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1 px-2"
                      onClick={() => onAttendance(appointment, "no_show")}
                      aria-label={`Non honoré : ${nameOf(appointment)}`}
                    >
                      <UserX aria-hidden />
                      Absent
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

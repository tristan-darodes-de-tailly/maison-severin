import { CalendarX } from "lucide-react";
import { formatTime, plural } from "@/lib/format";
import type { AgendaAppointment, AgendaStylist } from "@/server/salon/agenda";
import { nameOf, servicesOf } from "./appointment-look";

/** Rendez-vous annulés du jour : hors de la grille, mais pas oubliés. */
export function CancelledList({
  appointments,
  stylistOf,
  onOpen,
}: {
  appointments: AgendaAppointment[];
  stylistOf: (id: string) => AgendaStylist | undefined;
  onOpen: (appointment: AgendaAppointment) => void;
}) {
  return (
    <section aria-labelledby="annules" className="mt-5 max-md:hidden">
      <h2 id="annules" className="flex items-center gap-2 text-sm font-semibold text-muted">
        <CalendarX aria-hidden className="size-4" />
        {plural(appointments.length, "annulé")} ce jour-là
      </h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {appointments.map((appointment) => (
          <li key={appointment.id}>
            <button
              type="button"
              onClick={() => onOpen(appointment)}
              title={servicesOf(appointment)}
              className="rounded-md bg-paper px-3 py-2 text-sm ring-1 ring-line hover:ring-ink"
            >
              <span className="tabular-nums">{formatTime(appointment.start)}</span>{" "}
              <span className="text-muted line-through">{nameOf(appointment)}</span>, {stylistOf(appointment.stylistId)?.firstName}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

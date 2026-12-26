import { cn } from "@/lib/cn";
import type { AgendaData } from "@/server/salon/agenda";
import { workOf, type AgendaColumn, type HourRange } from "./geometry";
import { toLocal } from "@/lib/time";

const TOOTH: Record<string, string> = {
  confirmed: "bg-ink",
  completed: "bg-line-strong",
  no_show: "bg-no-show",
};

/**
 * Journée d'un coiffeur en réduction : le peigne de l'accueil, à l'échelle du
 * temps. La barre dit la présence, chaque dent un rendez-vous.
 */
export function DayTrack({
  data,
  column,
  hours,
  className,
}: {
  data: AgendaData;
  column: AgendaColumn;
  hours: HourRange;
  className?: string;
}) {
  const span = hours.endMinute - hours.startMinute;
  const place = (start: number, end: number) => {
    const from = toLocal(start).minutes - hours.startMinute;
    return { left: `${(from / span) * 100}%`, width: `${((end - start) / 60_000 / span) * 100}%` };
  };
  const mine = data.appointments.filter(
    (appointment) =>
      appointment.status !== "cancelled" &&
      appointment.stylistId === column.stylistId &&
      toLocal(appointment.start).date === column.date,
  );
  return (
    <span aria-hidden className={cn("relative block h-7", className)}>
      {workOf(data, column).map(({ start, end }) => (
        <span key={start} className="absolute top-0 h-[3px] bg-ink" style={place(start, end)} />
      ))}
      {mine.map((appointment) => (
        <span
          key={appointment.id}
          className="absolute top-0 bottom-0 px-px"
          style={place(appointment.start, appointment.blockedUntil)}
        >
          <span
            className={cn("block h-full rounded-b-sm", TOOTH[appointment.status])}
          />
        </span>
      ))}
    </span>
  );
}

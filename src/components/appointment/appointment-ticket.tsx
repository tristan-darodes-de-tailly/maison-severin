import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { capitalize, formatDay, formatTime } from "@/lib/format";
import type { AppointmentPhase, AppointmentView } from "@/server/booking/appointment-view";

/** Longueurs des dents, celles de l'emblème répétées. */
const TEETH = [75, 100, 60, 100, 45, 85, 75, 100, 60, 100, 45, 85, 75, 100, 60, 100, 45, 85, 75, 100, 60, 100, 45, 85];

/** Billet du rendez-vous : le jour et l'heure en grand, pendus à un peigne. */
export function AppointmentTicket({
  appointment: { startsAt, endsAt },
  phase,
  headingLevel: Heading = "p",
  details,
  children,
}: {
  appointment: Pick<AppointmentView, "startsAt" | "endsAt">;
  phase: AppointmentPhase;
  /** « h3 » dans une liste de rendez-vous, pour s'y repérer par les titres. */
  headingLevel?: "p" | "h3";
  /** Texte sous l'heure, quand le détail n'est pas affiché à côté. */
  details?: ReactNode;
  /** Actions. */
  children?: ReactNode;
}) {
  const isActive = phase === "open" || phase === "locked";
  const isCancelled = phase === "cancelled";
  return (
    <div className={cn("h-full overflow-hidden rounded-xl", isActive ? "bg-vermilion" : "bg-sunken")}>
      <div
        aria-hidden
        className={cn(
          "flex h-9 items-start justify-between border-t-[7px] px-6 sm:h-11 sm:px-8",
          isActive ? "border-ink" : "border-line-strong",
        )}
      >
        {TEETH.map((height, index) => (
          <span
            key={index}
            className={cn("w-[5px] rounded-b-[1.5px] sm:w-2", isActive ? "bg-ink" : "bg-line-strong")}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <div className="px-6 pt-5 pb-6 sm:px-8 sm:pb-8">
        <Heading className={cn(isCancelled && "text-muted line-through decoration-2")}>
          <span className="block text-lg font-semibold">{capitalize(formatDay(startsAt))}</span>
          <span className="mt-1 block font-brand text-[4.5rem] leading-[0.95] sm:text-[6rem]">
            {formatTime(startsAt)}
          </span>
        </Heading>
        <p className={cn("mt-2 text-lg", isCancelled && "text-muted")}>
          {isCancelled ? "Rendez-vous annulé" : `Fin vers ${formatTime(endsAt)}`}
        </p>
        {details && <div className="mt-3">{details}</div>}
        {children && <div className="mt-6 flex flex-col gap-3 sm:flex-row">{children}</div>}
      </div>
    </div>
  );
}

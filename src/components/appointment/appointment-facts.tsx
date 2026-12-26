import { cn } from "@/lib/cn";
import { formatDuration, formatPrice } from "@/lib/format";
import { MINUTE } from "@/lib/time";
import type { AppointmentPhase, AppointmentView } from "@/server/booking/appointment-view";

/** Détail d'un rendez-vous : avec qui, quoi, combien, où. */
export function AppointmentFacts({
  appointment,
  address,
  phase,
  className,
}: {
  appointment: AppointmentView;
  phase: AppointmentPhase;
  address: string;
  className?: string;
}) {
  const { startsAt, endsAt, stylist, lines, reference, totalPriceCents, customerNote } = appointment;
  const facts: [label: string, value: string][] = [
    ["Avec", stylist.firstName],
    [lines.length > 1 ? "Prestations" : "Prestation", lines.map((line) => line.name).join(", ")],
    ["Durée", formatDuration((endsAt.getTime() - startsAt.getTime()) / MINUTE)],
    [phase === "open" || phase === "locked" ? "Prix, à régler sur place" : "Prix", formatPrice(totalPriceCents)],
    ["Adresse", address],
    ["Référence", reference],
  ];
  if (customerNote) facts.push(["Votre mot", customerNote]);
  return (
    <dl className={className}>
      {facts.map(([label, value], index) => (
        <div
          key={label}
          className={cn("flex justify-between gap-6 py-3", index > 0 && "border-t border-line")}
        >
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

import { db } from "@/db";
import { formatDuration, formatPhone } from "@/lib/format";
import { renderCalendarFile } from "@/server/booking/ics";
import { findByManageToken } from "@/server/booking/service";
import { manageUrl } from "@/server/mail/outbox";
import { getSalon } from "@/server/salon/public-data";

export async function GET(_: Request, { params }: RouteContext<"/rendez-vous/[token]/agenda.ics">) {
  const appointment = await findByManageToken(db(), (await params).token);
  if (!appointment) return new Response(null, { status: 404 });

  const salon = await getSalon();
  const url = manageUrl(appointment.manageToken);
  const services = appointment.lines.map((line) => line.name).join(", ");
  const file = renderCalendarFile({
    id: appointment.id,
    startsAt: appointment.startsAt,
    endsAt: appointment.endsAt,
    sequence: Math.max(
      0,
      Math.floor((appointment.updatedAt.getTime() - appointment.createdAt.getTime()) / 1000),
    ),
    updatedAt: appointment.updatedAt,
    isCancelled: appointment.status === "cancelled",
    summary: `${salon.name} : ${services}`,
    location: `${salon.name}, ${salon.address}`,
    description: [
      `${services}, avec ${appointment.stylist.firstName}.`,
      `Référence ${appointment.reference}.`,
      `Déplacer ou annuler, jusqu’à ${formatDuration(salon.cancellationLimitMinutes)} avant : ${url}`,
      `Téléphone : ${formatPhone(salon.phone)}`,
    ].join("\n"),
    url,
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8; method=PUBLISH",
      // `inline` : le téléphone propose directement l'ajout à l'agenda.
      "Content-Disposition": `inline; filename="maison-severin-${appointment.reference}.ics"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

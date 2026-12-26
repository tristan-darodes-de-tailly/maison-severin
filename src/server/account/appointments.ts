import "server-only";
import { and, asc, desc, eq, gt, lte, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { appointmentLines, appointments } from "@/db/schema";
import { rebookHref } from "../booking/rebook";
import { canClientChange } from "../booking/service";
import { getSalon } from "../salon/public-data";

/** Visites passées affichées, les plus récentes. */
const HISTORY_LENGTH = 20;

/** Rendez-vous de la fiche client : à venir, puis passés ou annulés. */
export async function getClientAppointments(customerId: string) {
  const now = new Date();
  const details = {
    lines: { orderBy: asc(appointmentLines.position) },
    stylist: { columns: { firstName: true } },
  } as const;
  const mine = eq(appointments.customerId, customerId);
  const [salon, upcoming, history] = await Promise.all([
    getSalon(),
    db().query.appointments.findMany({
      where: and(mine, eq(appointments.status, "confirmed"), gt(appointments.startsAt, now)),
      orderBy: asc(appointments.startsAt),
      with: details,
    }),
    db().query.appointments.findMany({
      where: and(mine, or(ne(appointments.status, "confirmed"), lte(appointments.startsAt, now))),
      orderBy: desc(appointments.startsAt),
      limit: HISTORY_LENGTH,
      with: details,
    }),
  ]);
  return {
    salon,
    upcoming: upcoming.map((appointment) => ({
      ...appointment,
      canChange: canClientChange(appointment, salon, now),
    })),
    history: await Promise.all(
      history.map(async (appointment) => ({
        ...appointment,
        rebookHref: await rebookHref(appointment),
      })),
    ),
  };
}

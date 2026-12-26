/**
 * Porte d'entrée de toute écriture qui change la présence de l'équipe :
 * horaires, congés, fermetures, prestations réalisées, activation.
 *
 * L'écriture est faite dans une transaction, sous le verrou d'équipe, puis les
 * rendez-vous à venir sont relus avec les nouvelles règles. Si certains ne
 * tiennent plus et n'ont pas été acceptés, tout est annulé.
 */
import { and, asc, eq, gt } from "drizzle-orm";
import type { Database, Executor, Transaction } from "@/db";
import { appointmentLines, appointments } from "@/db/schema";
import { findMisplacement } from "@/domain/booking";
import { localDateOf } from "@/lib/time";
import { loadPlanning, loadSettings } from "../booking/planning";
import { lockTeam } from "../booking/service";
import { ImpactError, type DisplacedAppointment } from "./errors";

/** Rendez-vous confirmés à venir que les règles actuelles n'autoriseraient plus. */
export async function findDisplaced(
  database: Executor,
  now: Date,
): Promise<DisplacedAppointment[]> {
  const upcoming = await database.query.appointments.findMany({
    where: and(eq(appointments.status, "confirmed"), gt(appointments.startsAt, now)),
    orderBy: asc(appointments.startsAt),
    with: {
      customer: { columns: { firstName: true, lastName: true, phone: true } },
      stylist: { columns: { firstName: true } },
      lines: { orderBy: asc(appointmentLines.position) },
    },
  });
  const last = upcoming.at(-1);
  if (!last) return [];

  const settings = await loadSettings(database);
  const planning = await loadPlanning(database, settings, {
    from: localDateOf(now, settings.timeZone),
    to: localDateOf(last.startsAt, settings.timeZone),
  });
  return upcoming.flatMap((appointment) => {
    const { customer, stylist, lines } = appointment;
    // Une ligne dont la prestation a disparu ne peut plus être vérifiée.
    const serviceIds = lines.flatMap((line) => line.serviceId ?? []);
    const placed = {
      stylistId: appointment.stylistId,
      serviceIds,
      start: appointment.startsAt.getTime(),
      blockedUntil: appointment.blockedUntil.getTime(),
    };
    const reason = serviceIds.length > 0 ? findMisplacement(planning, placed, now) : null;
    if (!reason) return [];
    return [
      {
        id: appointment.id,
        reference: appointment.reference,
        start: placed.start,
        customerName: `${customer.firstName} ${customer.lastName}`,
        phone: customer.phone,
        stylistName: stylist.firstName,
        services: lines.map((line) => line.name).join(", "),
        reason,
      },
    ];
  });
}

export interface ChangeOptions {
  /**
   * Rendez-vous que la personne a vus et accepte de laisser en défaut. Si un
   * autre est apparu entre-temps, la confirmation est redemandée.
   */
  acceptedIds?: readonly string[];
  now?: Date;
}

export async function changeStaffing<Result>(
  database: Database,
  { acceptedIds = [], now = new Date() }: ChangeOptions,
  write: (transaction: Transaction) => Promise<Result>,
): Promise<Result> {
  return database.transaction(async (transaction) => {
    await lockTeam(transaction, "update");
    const known = new Set((await findDisplaced(transaction, now)).map(({ id }) => id));
    const result = await write(transaction);
    const displaced = (await findDisplaced(transaction, now)).filter(({ id }) => !known.has(id));
    if (displaced.some(({ id }) => !acceptedIds.includes(id))) throw new ImpactError(displaced);
    return result;
  });
}

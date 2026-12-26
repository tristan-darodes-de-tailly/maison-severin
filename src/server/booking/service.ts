/**
 * Écriture des rendez-vous : seule porte d'entrée pour créer, déplacer, annuler
 * ou changer le statut.
 *
 * Chaque opération revérifie la disponibilité dans sa transaction. Deux niveaux
 * protègent contre les validations simultanées :
 * - un verrou par jour fait passer les réservations l'une après l'autre, si bien
 *   que la seconde lit l'état laissé par la première ;
 * - la contrainte d'exclusion `appointments_no_overlap` a le dernier mot, quel
 *   que soit le chemin d'écriture. Son refus fait rejouer la transaction, qui
 *   voit alors l'état à jour.
 *
 * Les fonctions ne vérifient pas les droits : c'est le rôle des actions serveur.
 */
import { asc, eq, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db";
import { PG, postgresError } from "@/db/errors";
import {
  appointmentLines,
  appointments,
  stylists,
  type Appointment,
  type AppointmentOrigin,
  type AppointmentStatus,
  type SalonSettings,
} from "@/db/schema";
import {
  eligibleStylists,
  findRefusal,
  leastBusyStylist,
  sumServices,
  type BookingChannel,
  type SalonPlanning,
  type SlotRefusal,
  type SlotRequest,
} from "@/domain/booking";
import { addMinutes, localDateOf, MINUTE, type LocalDate } from "@/lib/time";
import { queueEmails } from "../mail/outbox";
import { loadActiveServices } from "./availability";
import { resolveCustomer, type BookingCustomer } from "./customers";
import { BookingError } from "./errors";
import { createManageToken, createReference } from "./identifiers";
import { loadPlanning, loadSettings } from "./planning";

const MAX_ATTEMPTS = 3;
const RETRYABLE: string[] = [PG.exclusionViolation, PG.uniqueViolation, PG.deadlockDetected];

/** Rejoue la transaction quand une écriture concurrente l'a fait échouer. */
async function withRetries<Result>(
  database: Database,
  work: (transaction: Transaction) => Promise<Result>,
): Promise<Result> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await database.transaction(work);
    } catch (error) {
      const code = postgresError(error)?.code;
      if (!code || !RETRYABLE.includes(code)) throw error;
      if (attempt === MAX_ATTEMPTS) {
        throw new BookingError(code === PG.exclusionViolation ? "slot_taken" : "busy");
      }
    }
  }
}

/**
 * Une réservation à la fois pour un jour donné. Sans ce verrou, plusieurs
 * insertions concurrentes s'attendent mutuellement sur la contrainte
 * d'exclusion, et PostgreSQL met une seconde à dénouer chaque interblocage.
 */
async function lockDay(transaction: Transaction, date: LocalDate): Promise<void> {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`rendez-vous:${date}`}, 0))`,
  );
}

/**
 * Verrou sur l'équipe. Les réservations le prennent en partage (`share`) et
 * attendent ainsi la fin d'une modification d'horaires ou de congés, qui doit
 * elle-même le prendre en exclusivité (`update`) avant d'écrire.
 */
export async function lockTeam(
  transaction: Transaction,
  strength: "share" | "update",
): Promise<void> {
  await transaction
    .select({ id: stylists.id })
    .from(stylists)
    .orderBy(asc(stylists.id))
    .for(strength);
}

function chooseStylist(
  planning: SalonPlanning,
  request: SlotRequest,
  start: Date,
  now: Date,
  channel: BookingChannel,
): string {
  if (request.stylistId !== null) {
    const refusal = findRefusal(
      planning,
      { ...request, stylistId: request.stylistId },
      start,
      now,
      channel,
    );
    if (refusal) throw new BookingError(refusal);
    return request.stylistId;
  }

  const refusals = new Set<SlotRefusal>();
  const available: string[] = [];
  for (const { id } of eligibleStylists(planning, request)) {
    const refusal = findRefusal(planning, { ...request, stylistId: id }, start, now, channel);
    if (refusal) refusals.add(refusal);
    else available.push(id);
  }
  const chosen = leastBusyStylist(
    planning,
    available,
    localDateOf(start, planning.rules.timeZone),
  );
  if (chosen) return chosen;

  // Personne n'est libre. Si l'un d'eux l'était avant un autre rendez-vous,
  // c'est la raison la plus utile à donner.
  if (refusals.has("slot_taken")) throw new BookingError("slot_taken");
  const [first = "not_qualified"] = refusals;
  throw new BookingError(first);
}

async function lockAppointment(
  transaction: Transaction,
  appointmentId: string,
): Promise<Appointment> {
  const [appointment] = await transaction
    .select()
    .from(appointments)
    .where(eq(appointments.id, appointmentId))
    .for("update");
  if (!appointment) throw new BookingError("not_found");
  return appointment;
}

/** Vrai si le client peut encore déplacer ou annuler lui-même. */
export function canClientChange(
  appointment: Pick<Appointment, "status" | "startsAt">,
  settings: Pick<SalonSettings, "cancellationLimitMinutes">,
  now: Date,
): boolean {
  const limit = settings.cancellationLimitMinutes * MINUTE;
  return appointment.status === "confirmed" && now.getTime() <= appointment.startsAt.getTime() - limit;
}

function assertChangeable(
  appointment: Appointment,
  settings: SalonSettings,
  channel: BookingChannel,
  now: Date,
): void {
  if (appointment.status !== "confirmed") throw new BookingError("not_modifiable");
  if (channel === "client" && !canClientChange(appointment, settings, now)) {
    throw new BookingError("too_late_to_change");
  }
}

export interface CreateAppointmentInput {
  serviceIds: string[];
  /** `null` : sans préférence, le salon attribue le coiffeur le moins chargé. */
  stylistId: string | null;
  startsAt: Date;
  customer: BookingCustomer;
  origin: AppointmentOrigin;
  customerNote?: string;
}

interface Options {
  now?: Date;
}

export async function createAppointment(
  database: Database,
  input: CreateAppointmentInput,
  { now = new Date() }: Options = {},
): Promise<Appointment> {
  const channel: BookingChannel = input.origin === "online" ? "client" : "salon";

  return withRetries(database, async (transaction) => {
    const settings = await loadSettings(transaction);
    const date = localDateOf(input.startsAt, settings.timeZone);
    await lockDay(transaction, date);
    await lockTeam(transaction, "share");
    const selected = await loadActiveServices(transaction, input.serviceIds);
    const totals = sumServices(selected);

    const planning = await loadPlanning(transaction, settings, { from: date, to: date });
    const stylistId = chooseStylist(
      planning,
      {
        serviceIds: input.serviceIds,
        blockedMinutes: totals.blockedMinutes,
        stylistId: input.stylistId,
      },
      input.startsAt,
      now,
      channel,
    );

    const customer = await resolveCustomer(transaction, input.customer, now);
    if (!customer) throw new BookingError("not_found");

    const [appointment] = await transaction
      .insert(appointments)
      .values({
        reference: createReference(),
        manageToken: createManageToken(),
        customerId: customer.id,
        stylistId,
        anyStylist: input.stylistId === null,
        startsAt: input.startsAt,
        endsAt: addMinutes(input.startsAt, totals.durationMinutes),
        blockedUntil: addMinutes(input.startsAt, totals.blockedMinutes),
        origin: input.origin,
        totalPriceCents: totals.priceCents,
        customerNote: input.customerNote ?? "",
        createdAt: now,
      })
      .returning();

    await transaction.insert(appointmentLines).values(
      selected.map((service, position) => ({
        appointmentId: appointment.id,
        serviceId: service.id,
        position,
        name: service.name,
        durationMinutes: service.durationMinutes,
        bufferMinutes: service.bufferMinutes,
        priceCents: service.priceCents,
      })),
    );
    await queueEmails(transaction, settings, appointment.id, "confirmation", { now });
    return appointment;
  });
}

export interface RescheduleInput {
  appointmentId: string;
  startsAt: Date;
  /** Absent : même coiffeur. `null` : sans préférence. */
  stylistId?: string | null;
  channel: BookingChannel;
}

/** Déplace un rendez-vous. Prestations, prix et référence ne changent pas. */
export async function rescheduleAppointment(
  database: Database,
  input: RescheduleInput,
  { now = new Date() }: Options = {},
): Promise<Appointment> {
  return withRetries(database, async (transaction) => {
    const settings = await loadSettings(transaction);
    const date = localDateOf(input.startsAt, settings.timeZone);
    await lockDay(transaction, date);
    await lockTeam(transaction, "share");
    const appointment = await lockAppointment(transaction, input.appointmentId);
    assertChangeable(appointment, settings, input.channel, now);

    const lines = await transaction
      .select()
      .from(appointmentLines)
      .where(eq(appointmentLines.appointmentId, appointment.id));
    const totals = sumServices(lines);
    const serviceIds = lines.map((line) => line.serviceId ?? `retired:${line.id}`);

    const planning = await loadPlanning(transaction, settings, {
      from: date,
      to: date,
      ignoreAppointmentId: appointment.id,
    });
    // Le coiffeur déjà prévu garde le rendez-vous même si, depuis, la
    // prestation a quitté le catalogue ou sa liste.
    const planningWithCurrent: SalonPlanning = {
      ...planning,
      stylists: planning.stylists.map((stylist) =>
        stylist.id === appointment.stylistId
          ? { ...stylist, serviceIds: [...stylist.serviceIds, ...serviceIds] }
          : stylist,
      ),
    };

    const requested = input.stylistId === undefined ? appointment.stylistId : input.stylistId;
    const stylistId = chooseStylist(
      planningWithCurrent,
      { serviceIds, blockedMinutes: totals.blockedMinutes, stylistId: requested },
      input.startsAt,
      now,
      input.channel,
    );
    const isUnchanged =
      stylistId === appointment.stylistId &&
      input.startsAt.getTime() === appointment.startsAt.getTime();
    if (isUnchanged) return appointment;

    const [updated] = await transaction
      .update(appointments)
      .set({
        stylistId,
        anyStylist: input.stylistId === undefined ? appointment.anyStylist : requested === null,
        startsAt: input.startsAt,
        endsAt: addMinutes(input.startsAt, totals.durationMinutes),
        blockedUntil: addMinutes(input.startsAt, totals.blockedMinutes),
        updatedAt: now,
      })
      .where(eq(appointments.id, appointment.id))
      .returning();
    await queueEmails(transaction, settings, appointment.id, "reschedule", {
      now,
      previousStartsAt: appointment.startsAt,
    });
    return updated;
  });
}

/** Annule un rendez-vous et libère aussitôt le créneau. */
export async function cancelAppointment(
  database: Database,
  input: { appointmentId: string; channel: BookingChannel },
  { now = new Date() }: Options = {},
): Promise<Appointment> {
  return database.transaction(async (transaction) => {
    const settings = await loadSettings(transaction);
    const appointment = await lockAppointment(transaction, input.appointmentId);
    assertChangeable(appointment, settings, input.channel, now);

    const [cancelled] = await transaction
      .update(appointments)
      .set({ status: "cancelled", cancelledAt: now, cancelledBy: input.channel, updatedAt: now })
      .where(eq(appointments.id, appointment.id))
      .returning();
    await queueEmails(transaction, settings, appointment.id, "cancellation", { now });
    return cancelled;
  });
}

/**
 * Pointage par le salon. Une erreur de saisie se corrige dans les deux sens ;
 * une annulation est définitive, car le créneau a pu être repris.
 */
export async function setAttendance(
  database: Database,
  input: { appointmentId: string; status: Exclude<AppointmentStatus, "cancelled"> },
  { now = new Date() }: Options = {},
): Promise<Appointment> {
  return database.transaction(async (transaction) => {
    const appointment = await lockAppointment(transaction, input.appointmentId);
    if (appointment.status === "cancelled") throw new BookingError("invalid_transition");
    if (input.status !== "confirmed" && appointment.startsAt > now) {
      throw new BookingError("not_started");
    }
    const [updated] = await transaction
      .update(appointments)
      .set({ status: input.status, updatedAt: now })
      .where(eq(appointments.id, appointment.id))
      .returning();
    return updated;
  });
}

/** Rendez-vous désigné par le secret de son lien personnel. */
export async function findByManageToken(database: Database, token: string) {
  // Un jeton mal formé ne mérite pas une requête.
  if (!/^[\w-]{43}$/.test(token)) return null;
  const appointment = await database.query.appointments.findFirst({
    where: eq(appointments.manageToken, token),
    with: {
      lines: { orderBy: asc(appointmentLines.position) },
      stylist: true,
      customer: { columns: { firstName: true, lastName: true, email: true, phone: true } },
    },
  });
  return appointment ?? null;
}

/**
 * Lecture de l'agenda pour l'écran. Tout est en identifiants, nombres et
 * chaînes : la même forme sert au rendu serveur et à la route JSON.
 */
import { and, asc, count, eq, gt, inArray, lt, lte, min, ne } from "drizzle-orm";
import type { Database } from "@/db";
import {
  appointmentLines,
  appointments,
  emails,
  stylists,
  timeOff,
  type AppointmentOrigin,
  type AppointmentStatus,
  type EmailKind,
  type StylistPattern,
  type TimeOffKind,
} from "@/db/schema";
import { rangesOn, subtract, withoutAppointments, type SalonPlanning } from "@/domain/booking";
import { addDays, dayBounds, localDateOf, type LocalDate } from "@/lib/time";
import { loadPlanning, loadSettings } from "../booking/planning";

export interface AgendaStylist {
  id: string;
  slug: string;
  firstName: string;
  pattern: StylistPattern;
  active: boolean;
}

export interface AgendaAppointment {
  id: string;
  reference: string;
  status: AppointmentStatus;
  origin: AppointmentOrigin;
  anyStylist: boolean;
  stylistId: string;
  /** Instants en millisecondes. */
  start: number;
  end: number;
  blockedUntil: number;
  customer: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    email: string | null;
    notes: string;
  };
  lines: { name: string; serviceId: string; durationMinutes: number; priceCents: number }[];
  totalPriceCents: number;
  customerNote: string;
  cancelledBy: "client" | "salon" | null;
  /** Messages rédigés, du plus ancien au plus récent. */
  emails: { id: string; kind: EmailKind }[];
}

export interface AgendaAbsence {
  id: string;
  /** `null` : fermeture du salon. */
  stylistId: string | null;
  kind: TimeOffKind;
  start: number;
  end: number;
  reason: string | null;
}

export interface AgendaData {
  from: LocalDate;
  to: LocalDate;
  today: LocalDate;
  /** Heure du serveur au moment de la lecture. */
  readAt: number;
  stylists: AgendaStylist[];
  /** Présence de l'équipe, agendas vides : l'écran y place `appointments`. */
  planning: SalonPlanning;
  appointments: AgendaAppointment[];
  absences: AgendaAbsence[];
}

export async function getAgenda(
  database: Database,
  { from, to }: { from: LocalDate; to: LocalDate },
  now = new Date(),
): Promise<AgendaData> {
  const settings = await loadSettings(database);
  const start = dayBounds(from, settings.timeZone).start;
  const end = dayBounds(to, settings.timeZone).end;

  const [team, planning, booked, absences] = await Promise.all([
    database.select().from(stylists).orderBy(asc(stylists.position)),
    loadPlanning(database, settings, { from, to }),
    database.query.appointments.findMany({
      where: and(lt(appointments.startsAt, end), gt(appointments.blockedUntil, start)),
      orderBy: asc(appointments.startsAt),
      with: {
        customer: {
          columns: { id: true, firstName: true, lastName: true, phone: true, email: true, notes: true },
        },
        lines: { orderBy: asc(appointmentLines.position) },
      },
    }),
    database
      .select()
      .from(timeOff)
      .where(and(lt(timeOff.startsAt, end), gt(timeOff.endsAt, start)))
      .orderBy(asc(timeOff.startsAt)),
  ]);
  const ids = booked.map(({ id }) => id);
  const messages =
    ids.length > 0
      ? await database
          .select({ id: emails.id, kind: emails.kind, appointmentId: emails.appointmentId })
          .from(emails)
          .where(and(inArray(emails.appointmentId, ids), ne(emails.status, "discarded")))
          .orderBy(asc(emails.scheduledFor), asc(emails.createdAt))
      : [];

  return {
    from,
    to,
    today: localDateOf(now, settings.timeZone),
    readAt: now.getTime(),
    stylists: team
      // Un coiffeur parti garde sa colonne tant qu'il lui reste des rendez-vous.
      .filter(({ id, active }) => active || booked.some((appointment) => appointment.stylistId === id))
      .map(({ id, slug, firstName, pattern, active }) => ({ id, slug, firstName, pattern, active })),
    planning: withoutAppointments(planning),
    appointments: booked.map((appointment) => ({
      id: appointment.id,
      reference: appointment.reference,
      status: appointment.status,
      origin: appointment.origin,
      anyStylist: appointment.anyStylist,
      stylistId: appointment.stylistId,
      start: appointment.startsAt.getTime(),
      end: appointment.endsAt.getTime(),
      blockedUntil: appointment.blockedUntil.getTime(),
      customer: appointment.customer,
      lines: appointment.lines.map((line) => ({
        name: line.name,
        serviceId: line.serviceId ?? `retired:${line.id}`,
        durationMinutes: line.durationMinutes,
        priceCents: line.priceCents,
      })),
      totalPriceCents: appointment.totalPriceCents,
      customerNote: appointment.customerNote,
      cancelledBy: appointment.cancelledBy,
      emails: messages
        .filter((message) => message.appointmentId === appointment.id)
        .map(({ id, kind }) => ({ id, kind })),
    })),
    absences: absences.map((absence) => ({
      id: absence.id,
      stylistId: absence.stylistId,
      kind: absence.kind,
      start: absence.startsAt.getTime(),
      end: absence.endsAt.getTime(),
      reason: absence.reason,
    })),
  };
}

const SEARCH_DAYS = 21;

/**
 * Jour montré à l'ouverture de l'agenda : aujourd'hui, ou le prochain jour
 * ouvert quand le salon est fermé.
 */
export async function getLandingDay(database: Database, now = new Date()): Promise<LocalDate> {
  const settings = await loadSettings(database);
  const today = localDateOf(now, settings.timeZone);
  const planning = await loadPlanning(database, settings, {
    from: today,
    to: addDays(today, SEARCH_DAYS),
  });
  for (let offset = 0; offset <= SEARCH_DAYS; offset++) {
    const date = addDays(today, offset);
    const opening = rangesOn(date, planning.openingHours, settings.timeZone);
    if (subtract(opening, planning.closures).length > 0) return date;
  }
  return today;
}

/** Date d'un rendez-vous, pour ouvrir l'agenda au bon endroit. */
export async function findAppointmentDay(
  database: Database,
  id: string,
): Promise<LocalDate | null> {
  const [found] = await database
    .select({ startsAt: appointments.startsAt })
    .from(appointments)
    .where(eq(appointments.id, id));
  return found ? localDateOf(found.startsAt) : null;
}

export interface UpcomingAppointment {
  id: string;
  start: number;
  customerName: string;
  customerNote: string;
  stylistName: string;
  services: string;
}

/** Prochains rendez-vous, de tout le salon ou d'un seul coiffeur. */
export async function getUpcoming(
  database: Database,
  { stylistId, limit }: { stylistId?: string; limit: number },
  now = new Date(),
): Promise<UpcomingAppointment[]> {
  const rows = await database.query.appointments.findMany({
    where: and(
      eq(appointments.status, "confirmed"),
      gt(appointments.startsAt, now),
      stylistId ? eq(appointments.stylistId, stylistId) : undefined,
    ),
    orderBy: [asc(appointments.startsAt), asc(appointments.id)],
    limit,
    with: {
      customer: { columns: { firstName: true, lastName: true } },
      stylist: { columns: { firstName: true } },
      lines: { orderBy: asc(appointmentLines.position), columns: { name: true } },
    },
  });
  return rows.map(({ id, startsAt, customer, customerNote, stylist, lines }) => ({
    id,
    start: startsAt.getTime(),
    customerName: `${customer.firstName} ${customer.lastName}`,
    customerNote,
    stylistName: stylist.firstName,
    services: lines.map(({ name }) => name).join(", "),
  }));
}

/** Rendez-vous terminés et jamais pointés : ils manquent au chiffre d'affaires. */
export async function getUnchecked(
  database: Database,
  stylistId?: string,
  now = new Date(),
): Promise<{ count: number; oldestDay: LocalDate | null }> {
  const [row] = await database
    .select({ total: count(), oldest: min(appointments.startsAt) })
    .from(appointments)
    .where(
      and(
        eq(appointments.status, "confirmed"),
        lte(appointments.endsAt, now),
        stylistId ? eq(appointments.stylistId, stylistId) : undefined,
      ),
    );
  return { count: row.total, oldestDay: row.oldest && localDateOf(row.oldest) };
}

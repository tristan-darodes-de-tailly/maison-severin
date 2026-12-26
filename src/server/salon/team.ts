/** Équipe : horaires, absences, prestations réalisées, activation. */
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { Database, Executor } from "@/db";
import {
  services,
  stylists,
  stylistServices,
  timeOff,
  workingHours,
  type TimeOff,
  type TimeOffKind,
} from "@/db/schema";
import type { WeeklyRange } from "@/domain/booking";
import { lockTeam } from "../booking/service";
import { SalonError } from "./errors";
import { changeStaffing, type ChangeOptions } from "./impact";

const unknownStylist = () => new SalonError("Ce coiffeur est introuvable.");

/** Toute l'équipe, membres inactifs compris, avec ses absences en cours ou à venir. */
export function getStaff(database: Executor, now = new Date()) {
  return database.query.stylists.findMany({
    orderBy: asc(stylists.position),
    with: {
      workingHours: { orderBy: [asc(workingHours.weekday), asc(workingHours.startMinute)] },
      services: true,
      timeOff: { where: gt(timeOff.endsAt, now), orderBy: asc(timeOff.startsAt) },
      user: { columns: { email: true, role: true } },
    },
  });
}
export type StaffMember = Awaited<ReturnType<typeof getStaff>>[number];

/** Fermetures exceptionnelles en cours ou à venir. */
export function getClosures(database: Executor, now = new Date()) {
  return database
    .select()
    .from(timeOff)
    .where(and(isNull(timeOff.stylistId), gt(timeOff.endsAt, now)))
    .orderBy(asc(timeOff.startsAt));
}

/** Remplace la semaine type d'un coiffeur. */
export function saveWorkingHours(
  database: Database,
  { stylistId, ranges }: { stylistId: string; ranges: WeeklyRange[] },
  options: ChangeOptions = {},
): Promise<void> {
  return changeStaffing(database, options, async (transaction) => {
    const [stylist] = await transaction.select().from(stylists).where(eq(stylists.id, stylistId));
    if (!stylist) throw unknownStylist();
    await transaction.delete(workingHours).where(eq(workingHours.stylistId, stylistId));
    if (ranges.length > 0) {
      await transaction.insert(workingHours).values(ranges.map((range) => ({ ...range, stylistId })));
    }
  });
}

export interface NewTimeOff {
  /** `null` : fermeture de tout le salon. */
  stylistId: string | null;
  kind: TimeOffKind;
  startsAt: Date;
  endsAt: Date;
  reason: string | null;
}

/** Pose un congé, une absence, une pause ou une fermeture. */
export function addTimeOff(
  database: Database,
  input: NewTimeOff,
  options: ChangeOptions = {},
): Promise<TimeOff> {
  return changeStaffing(database, options, async (transaction) => {
    if (input.startsAt >= input.endsAt) {
      throw new SalonError("La fin doit venir après le début.", "end");
    }
    if (input.stylistId) {
      const [stylist] = await transaction
        .select()
        .from(stylists)
        .where(eq(stylists.id, input.stylistId));
      if (!stylist) throw unknownStylist();
    }
    const [created] = await transaction.insert(timeOff).values(input).returning();
    return created;
  });
}

export async function findTimeOff(database: Executor, id: string): Promise<TimeOff | null> {
  const [found] = await database.select().from(timeOff).where(eq(timeOff.id, id));
  return found ?? null;
}

/** Retire une absence : la plage redevient aussitôt réservable. */
export function removeTimeOff(database: Database, id: string): Promise<void> {
  return database.transaction(async (transaction) => {
    await lockTeam(transaction, "update");
    const removed = await transaction.delete(timeOff).where(eq(timeOff.id, id)).returning();
    if (removed.length === 0) throw new SalonError("Cette absence a déjà été retirée.");
  });
}

/** Remplace la liste des prestations réalisées par un coiffeur. */
export function saveSkills(
  database: Database,
  { stylistId, serviceIds }: { stylistId: string; serviceIds: string[] },
  options: ChangeOptions = {},
): Promise<void> {
  return changeStaffing(database, options, async (transaction) => {
    const [stylist] = await transaction.select().from(stylists).where(eq(stylists.id, stylistId));
    if (!stylist) throw unknownStylist();
    const known = await transaction.select({ id: services.id }).from(services);
    if (serviceIds.some((id) => !known.some((service) => service.id === id))) {
      throw new SalonError("Une des prestations n’existe plus. Rechargez la page.");
    }
    await transaction.delete(stylistServices).where(eq(stylistServices.stylistId, stylistId));
    if (serviceIds.length > 0) {
      await transaction
        .insert(stylistServices)
        .values(serviceIds.map((serviceId) => ({ stylistId, serviceId })));
    }
  });
}

/** Un coiffeur inactif quitte la réservation en ligne ; son historique reste. */
export function setStylistActive(
  database: Database,
  { stylistId, active }: { stylistId: string; active: boolean },
  options: ChangeOptions = {},
): Promise<void> {
  return changeStaffing(database, options, async (transaction) => {
    const updated = await transaction
      .update(stylists)
      .set({ active })
      .where(eq(stylists.id, stylistId))
      .returning();
    if (updated.length === 0) throw unknownStylist();
    const remaining = await transaction.select().from(stylists).where(eq(stylists.active, true));
    if (remaining.length === 0) throw new SalonError("Le salon a besoin d’au moins un coiffeur actif.");
  });
}

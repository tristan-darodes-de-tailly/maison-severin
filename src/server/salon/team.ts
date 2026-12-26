/** Équipe : horaires, absences, prestations réalisées, activation, accès. */
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import type { Database, Executor, Transaction } from "@/db";
import { postgresError } from "@/db/errors";
import {
  services,
  sessions,
  stylists,
  stylistServices,
  timeOff,
  users,
  workingHours,
  type TimeOff,
  type TimeOffKind,
} from "@/db/schema";
import type { WeeklyRange } from "@/domain/booking";
import { freeSlug } from "@/lib/format";
import { createTemporaryPassword, hashPassword } from "../auth/password";
import { lockTeam } from "../booking/service";
import { isSharedAccount } from "../demo/accounts";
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

/**
 * Un coiffeur inactif quitte la réservation en ligne et perd l'espace salon ;
 * son historique reste. Ses sessions sont fermées : réactivé, il se reconnecte.
 */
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
    const [stylist] = updated;
    if (!stylist) throw unknownStylist();
    if (!active && stylist.userId) await closeStaffSessions(transaction, stylist.userId);
    const remaining = await transaction.select().from(stylists).where(eq(stylists.active, true));
    if (remaining.length === 0) throw new SalonError("Le salon a besoin d’au moins un coiffeur actif.");
  });
}

/** Déconnecte un coiffeur de tous ses appareils, jamais le gérant. */
async function closeStaffSessions(transaction: Transaction, userId: string): Promise<void> {
  const staff = transaction
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.role, "staff")));
  await transaction.delete(sessions).where(inArray(sessions.userId, staff));
}

/** Identifiants à transmettre de la main à la main : la base n'a que l'empreinte. */
export interface StaffCredentials {
  email: string;
  password: string;
}

export interface NewStylist {
  firstName: string;
  lastName: string;
  title: string;
  email: string;
}

const PATTERNS = stylists.pattern.enumValues;

/**
 * Ajoute un coiffeur et son accès. Sans horaires ni prestations, il n'est pas
 * encore réservable : ces réglages viennent ensuite, sur sa fiche.
 */
export async function addStylist(
  database: Database,
  { email, ...identity }: NewStylist,
): Promise<{ stylistId: string; credentials: StaffCredentials }> {
  const password = createTemporaryPassword();
  const passwordHash = await hashPassword(password);
  try {
    return await database.transaction(async (transaction) => {
      await lockTeam(transaction, "update");
      const team = await transaction.select().from(stylists);
      const [user] = await transaction
        .insert(users)
        .values({ email, passwordHash, role: "staff" })
        .returning({ id: users.id });
      const [stylist] = await transaction
        .insert(stylists)
        .values({
          ...identity,
          userId: user.id,
          slug: freeSlug(identity.firstName, team, "coiffeur"),
          pattern: PATTERNS[team.length % PATTERNS.length],
          position: Math.max(-1, ...team.map(({ position }) => position)) + 1,
        })
        .returning({ id: stylists.id });
      return { stylistId: stylist.id, credentials: { email, password } };
    });
  } catch (error) {
    if (postgresError(error)?.constraint === "users_email_key") {
      throw new SalonError("Un compte utilise déjà cette adresse.", "email");
    }
    throw error;
  }
}

/** Remplace un mot de passe oublié, et déconnecte les appareils encore ouverts. */
export async function renewStaffPassword(
  database: Database,
  stylistId: string,
): Promise<StaffCredentials> {
  const password = createTemporaryPassword();
  const passwordHash = await hashPassword(password);
  return database.transaction(async (transaction) => {
    const [account] = await transaction
      .select({ userId: users.id, email: users.email })
      .from(stylists)
      .innerJoin(users, eq(users.id, stylists.userId))
      .where(and(eq(stylists.id, stylistId), eq(users.role, "staff")));
    if (!account) throw new SalonError("Ce coiffeur n’a pas d’accès à renouveler.");
    if (isSharedAccount(account.email)) {
      throw new SalonError("Ce compte est partagé par tous les visiteurs : son mot de passe ne change pas.");
    }
    await transaction.update(users).set({ passwordHash }).where(eq(users.id, account.userId));
    await closeStaffSessions(transaction, account.userId);
    return { email: account.email, password };
  });
}

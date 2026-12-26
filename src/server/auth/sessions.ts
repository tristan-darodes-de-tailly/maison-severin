/** Sessions en base. Le cookie porte un jeton, la base n'en garde que l'empreinte. */
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { Executor } from "@/db";
import { customers, sessions, stylists, users, type UserRole } from "@/db/schema";
import { DAY } from "@/lib/time";

export const SESSION_DURATION = 30 * DAY;

export interface CurrentUser {
  id: string;
  email: string;
  role: UserRole;
  /** Prénom et nom de la fiche coiffeur ou client rattachée. */
  firstName: string;
  lastName: string;
  stylistId: string | null;
  customerId: string | null;
}

/**
 * Un coiffeur désactivé perd l'espace salon. Pas le gérant : retiré de l'agenda,
 * il dirige toujours le salon et doit pouvoir se remettre au planning.
 */
export const isAccessCut = (role: UserRole, stylistActive: boolean | null) =>
  role === "staff" && stylistActive === false;

/** Identifiant de la session en base, tiré du jeton du cookie. */
export const sessionId = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(
  database: Executor,
  userId: string,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DURATION);
  await database.delete(sessions).where(lte(sessions.expiresAt, now));
  await database.insert(sessions).values({ id: sessionId(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function findSessionUser(
  database: Executor,
  token: string,
  now = new Date(),
): Promise<CurrentUser | null> {
  const [row] = await database
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      stylistId: stylists.id,
      stylistFirstName: stylists.firstName,
      stylistLastName: stylists.lastName,
      stylistActive: stylists.active,
      customerId: customers.id,
      customerFirstName: customers.firstName,
      customerLastName: customers.lastName,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(stylists, eq(stylists.userId, users.id))
    .leftJoin(customers, eq(customers.userId, users.id))
    .where(and(eq(sessions.id, sessionId(token)), gt(sessions.expiresAt, now)));
  if (!row || isAccessCut(row.role, row.stylistActive)) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    firstName: row.stylistFirstName ?? row.customerFirstName ?? row.email.split("@")[0],
    lastName: row.stylistLastName ?? row.customerLastName ?? "",
    stylistId: row.stylistId,
    customerId: row.customerId,
  };
}

export async function deleteSession(database: Executor, token: string): Promise<void> {
  await database.delete(sessions).where(eq(sessions.id, sessionId(token)));
}

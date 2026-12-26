/** Modifications qu'une personne fait sur son propre compte. */
import { and, eq, ne } from "drizzle-orm";
import type { Database } from "@/db";
import { PG, postgresError } from "@/db/errors";
import { customers, sessions, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "../auth/password";
import { sessionId } from "../auth/sessions";
import { clearRateLimit, consumeRateLimit, RATE_LIMITS } from "../security/rate-limit";

export type CredentialsResult =
  | { ok: true }
  | { ok: false; reason: "wrong_password" | "email_taken" }
  | { ok: false; reason: "rate_limited"; retryAfterMinutes: number };

export async function updateIdentity(
  database: Database,
  userId: string,
  identity: { firstName: string; lastName: string; phone: string | null },
): Promise<void> {
  await database.update(customers).set(identity).where(eq(customers.userId, userId));
}

/**
 * Change le courriel ou le mot de passe, contre le mot de passe actuel : une
 * session laissée ouverte ne suffit pas à prendre le compte. Les autres
 * appareils sont déconnectés.
 */
export async function changeCredentials(
  database: Database,
  input: {
    userId: string;
    /** Jeton de la session en cours, seule conservée. */
    sessionToken: string;
    currentPassword: string;
    change: { email: string } | { password: string };
  },
  now = new Date(),
): Promise<CredentialsResult> {
  const { userId, sessionToken, currentPassword, change } = input;
  const limit = await consumeRateLimit(database, RATE_LIMITS.credentials, userId, now);
  if (!limit.allowed) {
    return { ok: false, reason: "rate_limited", retryAfterMinutes: limit.retryAfterMinutes };
  }

  const [user] = await database.select().from(users).where(eq(users.id, userId));
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    return { ok: false, reason: "wrong_password" };
  }

  const values =
    "email" in change
      ? { email: change.email }
      : { passwordHash: await hashPassword(change.password) };
  try {
    await database.transaction(async (transaction) => {
      await transaction.update(users).set(values).where(eq(users.id, userId));
      if ("email" in change) {
        await transaction
          .update(customers)
          .set({ email: change.email })
          .where(eq(customers.userId, userId));
      }
      await transaction
        .delete(sessions)
        .where(and(eq(sessions.userId, userId), ne(sessions.id, sessionId(sessionToken))));
    });
  } catch (error) {
    if (postgresError(error)?.code === PG.uniqueViolation) {
      return { ok: false, reason: "email_taken" };
    }
    throw error;
  }
  await clearRateLimit(database, RATE_LIMITS.credentials, userId);
  return { ok: true };
}

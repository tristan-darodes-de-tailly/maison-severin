/** Limitation de débit à fenêtre fixe, en base pour valoir sur toutes les instances. */
import { createHash } from "node:crypto";
import { eq, lte, sql } from "drizzle-orm";
import type { Executor } from "@/db";
import { rateLimits } from "@/db/schema";
import { MINUTE } from "@/lib/time";

export interface RateLimit {
  /** Nom du compteur, par exemple `connexion:adresse`. */
  name: string;
  limit: number;
  windowMinutes: number;
}

export const RATE_LIMITS = {
  loginByAddress: { name: "connexion:adresse", limit: 30, windowMinutes: 15 },
  loginByAccount: { name: "connexion:compte", limit: 5, windowMinutes: 15 },
  credentials: { name: "compte:identifiants", limit: 5, windowMinutes: 15 },
  signUp: { name: "inscription", limit: 10, windowMinutes: 60 },
  demoLogin: { name: "demonstration", limit: 40, windowMinutes: 15 },
  booking: { name: "reservation", limit: 10, windowMinutes: 60 },
} as const satisfies Record<string, RateLimit>;

/** Les adresses IP et les courriels ne sont conservés que sous forme d'empreinte. */
const keyOf = (rule: RateLimit, subject: string) =>
  `${rule.name}:${createHash("sha256").update(subject).digest("base64url")}`;

/**
 * Compte une tentative et dit si elle est permise. Le comptage précède le
 * travail coûteux et se fait en une requête : des appels parallèles ne passent
 * pas entre les mailles.
 */
export async function consumeRateLimit(
  database: Executor,
  rule: RateLimit,
  subject: string,
  now = new Date(),
): Promise<{ allowed: boolean; retryAfterMinutes: number }> {
  const expiresAt = new Date(now.getTime() + rule.windowMinutes * MINUTE);
  await database.delete(rateLimits).where(lte(rateLimits.expiresAt, now));
  const [counter] = await database
    .insert(rateLimits)
    .values({ key: keyOf(rule, subject), count: 1, expiresAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning();
  return {
    allowed: counter.count <= rule.limit,
    retryAfterMinutes: Math.max(1, Math.ceil((counter.expiresAt.getTime() - now.getTime()) / MINUTE)),
  };
}

export async function clearRateLimit(
  database: Executor,
  rule: RateLimit,
  subject: string,
): Promise<void> {
  await database.delete(rateLimits).where(eq(rateLimits.key, keyOf(rule, subject)));
}

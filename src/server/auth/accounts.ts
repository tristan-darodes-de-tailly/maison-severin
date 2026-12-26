import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { PG, postgresError } from "@/db/errors";
import { customers, stylists, users, type UserRole } from "@/db/schema";
import { clearRateLimit, consumeRateLimit, RATE_LIMITS } from "../security/rate-limit";
import { hashPassword, verifyPassword } from "./password";
import { isAccessCut } from "./sessions";

export type AuthResult =
  | { ok: true; userId: string; role: UserRole }
  | { ok: false; reason: "invalid_credentials" | "email_taken" | "access_cut" }
  | { ok: false; reason: "rate_limited"; retryAfterMinutes: number };

/** Empreinte d'un mot de passe que personne ne connaît, calculée une seule fois. */
let decoy: Promise<string> | undefined;

/**
 * Vérifie un courriel et un mot de passe. Un compte inexistant coûte le même
 * temps qu'un mauvais mot de passe et donne la même réponse.
 */
export async function authenticate(
  database: Database,
  credentials: { email: string; password: string; address: string },
  now = new Date(),
): Promise<AuthResult> {
  const { email, password, address } = credentials;
  const account = `${email}|${address}`;
  const byAddress = await consumeRateLimit(database, RATE_LIMITS.loginByAddress, address, now);
  const byAccount = await consumeRateLimit(database, RATE_LIMITS.loginByAccount, account, now);
  const blocked = [byAddress, byAccount].find((result) => !result.allowed);
  if (blocked) {
    return { ok: false, reason: "rate_limited", retryAfterMinutes: blocked.retryAfterMinutes };
  }

  const [user] = await database
    .select({
      id: users.id,
      role: users.role,
      passwordHash: users.passwordHash,
      stylistActive: stylists.active,
    })
    .from(users)
    .leftJoin(stylists, eq(stylists.userId, users.id))
    .where(eq(users.email, email));
  decoy ??= hashPassword(crypto.randomUUID());
  const matches = await verifyPassword(password, user?.passwordHash ?? (await decoy));
  if (!user || !matches) return { ok: false, reason: "invalid_credentials" };

  await clearRateLimit(database, RATE_LIMITS.loginByAccount, account);
  // Dit seulement après le bon mot de passe : un inconnu n'apprend rien.
  if (isAccessCut(user.role, user.stylistActive)) return { ok: false, reason: "access_cut" };
  return { ok: true, userId: user.id, role: user.role };
}

/**
 * Crée un compte client et sa fiche.
 *
 * Les rendez-vous pris auparavant sans compte avec la même adresse ne sont pas
 * rattachés : l'adresse n'est pas vérifiée, et le faire montrerait l'historique
 * d'une personne à qui connaît son courriel.
 */
export async function registerClient(
  database: Database,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    password: string;
    address: string;
  },
  now = new Date(),
): Promise<AuthResult> {
  const { allowed, retryAfterMinutes } = await consumeRateLimit(
    database,
    RATE_LIMITS.signUp,
    input.address,
    now,
  );
  if (!allowed) return { ok: false, reason: "rate_limited", retryAfterMinutes };

  const passwordHash = await hashPassword(input.password);
  try {
    return await database.transaction(async (transaction) => {
      const [user] = await transaction
        .insert(users)
        .values({ email: input.email, passwordHash, role: "client" })
        .returning();
      await transaction.insert(customers).values({
        userId: user.id,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
      });
      return { ok: true, userId: user.id, role: user.role };
    });
  } catch (error) {
    if (postgresError(error)?.code === PG.uniqueViolation) {
      return { ok: false, reason: "email_taken" };
    }
    throw error;
  }
}

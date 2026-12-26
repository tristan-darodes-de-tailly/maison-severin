import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/db";
import type { UserRole } from "@/db/schema";
import { FORBIDDEN_PATH, LOGIN_PATH, SESSION_COOKIE } from "@/lib/auth-routes";
import { env } from "@/lib/env";
import { createSession, deleteSession, findSessionUser, type CurrentUser } from "./sessions";

/** Utilisateur connecté, ou `null`. Lu une seule fois par requête. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // L'expiration se compare à l'heure courante : jamais pendant un prérendu.
  await connection();
  return findSessionUser(db(), token);
});

/**
 * Exige un des rôles donnés. À appeler au début de **chaque** page protégée et
 * de **chaque** action serveur : une action est joignable directement, sans
 * passer par la page qui l'affiche.
 */
export async function requireRole(...roles: [UserRole, ...UserRole[]]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(LOGIN_PATH);
  if (!roles.includes(user.role)) redirect(FORBIDDEN_PATH);
  return user;
}

/** Toute l'équipe du salon. */
export const requireStaff = () => requireRole("owner", "staff");
/** Le gérant seul : réglages, équipe, prestations, chiffres. */
export const requireOwner = () => requireRole("owner");

/** Ouvre une session et pose le cookie. Dans une action serveur uniquement. */
export async function startSession(userId: string): Promise<void> {
  const store = await cookies();
  const previous = store.get(SESSION_COOKIE)?.value;
  if (previous) await deleteSession(db(), previous);

  const { token, expiresAt } = await createSession(db(), userId);
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().APP_URL.startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(db(), token);
  store.delete(SESSION_COOKIE);
}

/**
 * Adresse du visiteur, pour la limitation de débit. Se fie à l'en-tête posé par
 * l'hébergeur : hors d'un proxy de confiance, il est falsifiable.
 */
export async function clientAddress(): Promise<string> {
  const store = await headers();
  return (
    store.get("x-real-ip") ?? store.get("x-forwarded-for")?.split(",")[0].trim() ?? "inconnue"
  );
}

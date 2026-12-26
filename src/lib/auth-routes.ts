/** Constantes partagées entre `proxy.ts`, les pages et le serveur. */
import type { UserRole } from "@/db/schema";

export const SESSION_COOKIE = "severin_session";
export const LOGIN_PATH = "/connexion";
export const FORBIDDEN_PATH = "/acces-reserve";

/** Accueil de chaque rôle après connexion. */
export function homePathFor(role: UserRole): string {
  if (role === "client") return "/compte";
  return role === "owner" ? "/salon" : "/salon/agenda";
}

/**
 * Page demandée avant la connexion, si elle appartient bien à ce site. Écarte
 * les adresses externes (`//site`, `/\site`) glissées dans le lien, y compris
 * celles que la normalisation fait apparaître : `/.//site` devient `//site`.
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;
  const base = "http://interne.invalid";
  try {
    const url = new URL(next, base);
    const isExternal = url.origin !== base || url.pathname.startsWith("//");
    return isExternal ? null : url.pathname + url.search;
  } catch {
    return null;
  }
}

export function loginPathFor(next: string): string {
  return `${LOGIN_PATH}?suite=${encodeURIComponent(next)}`;
}

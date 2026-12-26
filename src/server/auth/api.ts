import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "./session";

/**
 * Garde des routes JSON de l'espace salon : un code d'erreur, là où une page
 * redirigerait. Renvoie `null` quand l'accès est permis.
 */
export async function refuseUnlessStaff(): Promise<NextResponse | null> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "Session expirée." }, { status: 401 });
  if (user.role === "client") return NextResponse.json({ message: "Accès réservé." }, { status: 403 });
  return null;
}

/** Données privées : jamais gardées par un intermédiaire. */
export const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

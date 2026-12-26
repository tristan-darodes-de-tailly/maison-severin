import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { appointments } from "@/db/schema";
import { isManageToken } from "./identifiers";

/** Dit seulement si le lien personnel existe, pour répondre 404 avant tout rendu. */
export async function manageTokenExists(database: Database, token: string): Promise<boolean> {
  if (!isManageToken(token)) return false;
  const found = await database
    .select({ id: appointments.id })
    .from(appointments)
    .where(eq(appointments.manageToken, token));
  return found.length > 0;
}

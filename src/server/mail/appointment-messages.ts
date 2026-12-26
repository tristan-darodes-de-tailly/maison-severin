import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { emails } from "@/db/schema";

/** Messages d'un rendez-vous, du plus ancien au plus récent, sans les rappels abandonnés. */
export function getAppointmentMessages(appointmentId: string) {
  return db()
    .select()
    .from(emails)
    .where(and(eq(emails.appointmentId, appointmentId), ne(emails.status, "discarded")))
    .orderBy(asc(emails.scheduledFor), asc(emails.createdAt));
}

/** Lecture de la boîte d'envoi pour l'espace salon. */
import { and, asc, count, desc, eq, gt, lte } from "drizzle-orm";
import type { Database } from "@/db";
import { appointments, emails, type EmailKind } from "@/db/schema";

export const EMAILS_PER_PAGE = 25;

/** Messages arrivés à échéance, ou rappels encore à venir. */
export async function listEmails(
  database: Database,
  { kind, isScheduled, page }: { kind: EmailKind | null; isScheduled: boolean; page: number },
  now = new Date(),
) {
  const where = and(
    isScheduled ? gt(emails.scheduledFor, now) : lte(emails.scheduledFor, now),
    kind ? eq(emails.kind, kind) : undefined,
  );
  // Du plus récent au plus ancien ; les rappels à venir, du plus proche au plus lointain.
  const order = isScheduled ? asc : desc;
  const [{ total }] = await database.select({ total: count() }).from(emails).where(where);
  const pageCount = Math.max(1, Math.ceil(total / EMAILS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pageCount);
  const rows = await database
    .select({
      id: emails.id,
      kind: emails.kind,
      status: emails.status,
      recipientName: emails.recipientName,
      subject: emails.subject,
      scheduledFor: emails.scheduledFor,
    })
    .from(emails)
    .where(where)
    .orderBy(order(emails.scheduledFor), order(emails.id))
    .limit(EMAILS_PER_PAGE)
    .offset((current - 1) * EMAILS_PER_PAGE);
  return { rows, total, page: current, pageCount };
}

export async function findEmail(database: Database, id: string) {
  const [found] = await database
    .select({ email: emails, appointment: { id: appointments.id, startsAt: appointments.startsAt } })
    .from(emails)
    .leftJoin(appointments, eq(appointments.id, emails.appointmentId))
    .where(eq(emails.id, id));
  return found ?? null;
}

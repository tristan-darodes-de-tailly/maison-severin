/**
 * Boîte d'envoi. Aucun courriel ne part : les messages sont rédigés et
 * enregistrés dans la même transaction que le rendez-vous. Brancher un vrai
 * fournisseur revient à traiter les lignes `queued` arrivées à échéance.
 */
import { and, eq, gt } from "drizzle-orm";
import type { Executor } from "@/db";
import {
  appointmentLines,
  appointments,
  customers,
  emails,
  stylists,
  type EmailKind,
  type SalonSettings,
} from "@/db/schema";
import { env } from "@/lib/env";
import { HOUR, MINUTE } from "@/lib/time";
import { renderEmail, type EmailContext } from "./templates";

export const REMINDER_LEAD = 24 * HOUR;

export function manageUrl(token: string): string {
  return `${env().APP_URL}/rendez-vous/${token}`;
}

/** Rédige les messages d'un rendez-vous. Sans adresse connue, n'écrit rien. */
export async function queueEmails(
  database: Executor,
  settings: SalonSettings,
  appointmentId: string,
  kind: Exclude<EmailKind, "reminder">,
  { now, previousStartsAt }: { now: Date; previousStartsAt?: Date },
): Promise<void> {
  const [row] = await database
    .select({ appointment: appointments, customer: customers, stylist: stylists })
    .from(appointments)
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .innerJoin(stylists, eq(stylists.id, appointments.stylistId))
    .where(eq(appointments.id, appointmentId));
  if (!row) return;
  const { appointment, customer, stylist } = row;

  // Un déplacement ou une annulation rend caduc le rappel encore à venir.
  await database
    .update(emails)
    .set({ status: "discarded" })
    .where(
      and(
        eq(emails.appointmentId, appointmentId),
        eq(emails.kind, "reminder"),
        gt(emails.scheduledFor, now),
      ),
    );
  if (!customer.email) return;
  // Le salon range parfois son agenda après coup : le client n'a rien à en savoir.
  if (kind === "cancellation" && appointment.startsAt <= now) return;

  const lines = await database
    .select({ name: appointmentLines.name })
    .from(appointmentLines)
    .where(eq(appointmentLines.appointmentId, appointmentId))
    .orderBy(appointmentLines.position);

  const context: EmailContext = {
    salon: settings,
    customer,
    stylistName: stylist.firstName,
    startsAt: appointment.startsAt,
    durationMinutes: (appointment.endsAt.getTime() - appointment.startsAt.getTime()) / MINUTE,
    totalPriceCents: appointment.totalPriceCents,
    serviceNames: lines.map((line) => line.name),
    reference: appointment.reference,
    manageUrl: manageUrl(appointment.manageToken),
    cancellationLimitMinutes: settings.cancellationLimitMinutes,
    previousStartsAt,
  };

  const message = (messageKind: EmailKind, scheduledFor: Date) => ({
    appointmentId,
    kind: messageKind,
    recipientName: `${customer.firstName} ${customer.lastName}`,
    recipientEmail: customer.email!,
    scheduledFor,
    createdAt: now,
    ...renderEmail(messageKind, context),
  });

  const messages = [message(kind, now)];
  const reminderAt = new Date(appointment.startsAt.getTime() - REMINDER_LEAD);
  if (kind !== "cancellation" && reminderAt > now) messages.push(message("reminder", reminderAt));
  await database.insert(emails).values(messages);
}

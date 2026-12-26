"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { ANY_STYLIST, parseClock } from "@/lib/booking-draft";
import { fromLocal } from "@/lib/time";
import {
  customerDetails,
  customerNote,
  fieldErrors,
  localDate,
  phoneNumber,
  serviceSelection,
} from "@/lib/validation";
import { clientAddress, getCurrentUser } from "../auth/session";
import { getCatalogue, getTeam } from "../salon/public-data";
import { consumeRateLimit, RATE_LIMITS } from "../security/rate-limit";
import type { BookingCustomer } from "./customers";
import { BookingError, isSlotRefusal } from "./errors";
import { cancelAppointment, createAppointment, findByManageToken, rescheduleAppointment } from "./service";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

const tooManyAttempts = (minutes: number) =>
  `Trop de demandes depuis cette connexion. Réessayez dans ${minutes}\u00a0min, ou appelez le salon.`;

/** Horaire tel que l'écran l'envoie : date et heure du salon. */
const slot = z
  .object({
    date: localDate,
    minutes: z.string().transform((value, context) => {
      const minutes = parseClock(value);
      if (minutes !== null) return minutes;
      context.addIssue({ code: "custom", message: "Heure invalide." });
      return z.NEVER;
    }),
  })
  .transform(({ date, minutes }) => fromLocal(date, minutes));

const readSlot = (form: FormData) =>
  slot.safeParse({ date: text(form, "jour"), minutes: text(form, "heure") });

/** Coiffeur demandé : `null` sans préférence, `undefined` s'il n'existe pas. */
async function readStylist(form: FormData): Promise<string | null | undefined> {
  const slug = text(form, "coiffeur");
  if (slug === ANY_STYLIST) return null;
  return (await getTeam()).find((stylist) => stylist.slug === slug)?.id;
}

/* -------------------------------------------------------------- Réservation */

export interface BookingFormState {
  /** Erreur générale. */
  message?: string;
  /** Erreurs par champ. */
  errors?: Record<string, string>;
  /** L'horaire n'est plus réservable : il faut en choisir un autre. */
  unavailable?: string;
}

export async function bookAppointment(
  _: BookingFormState,
  form: FormData,
): Promise<BookingFormState> {
  const catalogue = (await getCatalogue()).flatMap((category) => category.services);
  const serviceIds = serviceSelection.safeParse(
    text(form, "prestations")
      .split(",")
      .map((slug) => catalogue.find((service) => service.slug === slug)?.id),
  );
  const stylistId = await readStylist(form);
  const startsAt = readSlot(form);
  if (!serviceIds.success || stylistId === undefined || !startsAt.success) {
    return { message: "Votre sélection n’est plus valable. Reprenez-la depuis la première étape." };
  }

  const customer = await readCustomer(form);
  if (!customer.ok) return customer.state;

  const { allowed, retryAfterMinutes } = await consumeRateLimit(
    db(),
    RATE_LIMITS.booking,
    await clientAddress(),
  );
  if (!allowed) return { message: tooManyAttempts(retryAfterMinutes) };

  let token: string;
  try {
    const appointment = await createAppointment(db(), {
      serviceIds: serviceIds.data,
      stylistId,
      startsAt: startsAt.data,
      customer: customer.customer,
      customerNote: customer.note,
      origin: "online",
    });
    token = appointment.manageToken;
  } catch (error) {
    if (!(error instanceof BookingError)) throw error;
    return isSlotRefusal(error.code) ? { unavailable: error.message } : { message: error.message };
  }
  // « Retour » ne doit pas ramener au formulaire déjà envoyé.
  redirect(`/rendez-vous/${token}/confirmation`, RedirectType.replace);
}

/** Coordonnées : celles du compte pour un client connecté, sinon la saisie. */
async function readCustomer(
  form: FormData,
): Promise<
  { ok: true; customer: BookingCustomer; note: string } | { ok: false; state: BookingFormState }
> {
  const user = await getCurrentUser();
  const isClient = user?.role === "client";
  if (text(form, "compte") !== "" && !isClient) {
    refresh();
    const message = "Votre session a expiré. Reconnectez-vous, ou indiquez vos coordonnées.";
    return { ok: false, state: { message } };
  }

  const contact = { phone: text(form, "phone"), note: text(form, "note") };
  if (isClient) {
    const parsed = z.object({ phone: phoneNumber, note: customerNote }).safeParse(contact);
    if (!parsed.success) return { ok: false, state: { errors: fieldErrors(parsed.error) } };
    const { firstName, lastName, email } = user;
    return {
      ok: true,
      customer: {
        kind: "account",
        userId: user.id,
        details: { firstName, lastName, email, phone: parsed.data.phone },
      },
      note: parsed.data.note,
    };
  }

  const parsed = customerDetails.extend({ note: customerNote }).safeParse({
    ...contact,
    firstName: text(form, "firstName"),
    lastName: text(form, "lastName"),
    email: text(form, "email"),
  });
  if (!parsed.success) return { ok: false, state: { errors: fieldErrors(parsed.error) } };
  const { note, ...details } = parsed.data;
  return { ok: true, customer: { kind: "guest", details }, note };
}

/* ------------------------------------------------------------ Lien personnel */

/*
 * Le jeton vaut autorisation : il ne se devine pas et ne donne accès qu'à son
 * propre rendez-vous. La limite fixée par le salon est vérifiée par le service.
 */

export interface RescheduleState {
  message?: string;
  unavailable?: string;
}

export async function rescheduleByToken(
  _: RescheduleState,
  form: FormData,
): Promise<RescheduleState> {
  const token = text(form, "jeton");
  const appointment = await findByManageToken(db(), token);
  const startsAt = readSlot(form);
  const stylistId = await readStylist(form);
  if (!appointment || !startsAt.success || stylistId === undefined) {
    return { message: "Cette demande n’est plus valable. Rechargez la page." };
  }

  const { allowed, retryAfterMinutes } = await consumeRateLimit(
    db(),
    RATE_LIMITS.booking,
    await clientAddress(),
  );
  if (!allowed) return { message: tooManyAttempts(retryAfterMinutes) };

  try {
    await rescheduleAppointment(db(), {
      appointmentId: appointment.id,
      startsAt: startsAt.data,
      stylistId,
      channel: "client",
    });
  } catch (error) {
    if (!(error instanceof BookingError)) throw error;
    return isSlotRefusal(error.code) ? { unavailable: error.message } : { message: error.message };
  }
  redirect(`/rendez-vous/${token}?fait=deplace`, RedirectType.replace);
}

export interface CancelState {
  message?: string;
}

export async function cancelByToken(_: CancelState, form: FormData): Promise<CancelState> {
  const appointment = await findByManageToken(db(), text(form, "jeton"));
  if (!appointment) return { message: "Ce rendez-vous est introuvable." };
  try {
    await cancelAppointment(db(), { appointmentId: appointment.id, channel: "client" });
  } catch (error) {
    if (!(error instanceof BookingError)) throw error;
    return { message: error.message };
  }
  redirect(`/rendez-vous/${appointment.manageToken}?fait=annule`, RedirectType.replace);
}

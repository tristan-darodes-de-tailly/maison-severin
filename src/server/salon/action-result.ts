import type { z } from "zod";
import { fieldErrors } from "@/lib/validation";
import { BookingError, salonMessage } from "../booking/errors";
import { ImpactError, SalonError, type DisplacedAppointment } from "./errors";

/** Réponse d'une action de l'espace salon. */
export type ActionResult<Data = object> =
  | ({ ok: true } & Data)
  | {
      ok: false;
      message: string;
      /** Erreurs par champ. */
      errors?: Record<string, string>;
      /** Rendez-vous touchés, à confirmer avant de recommencer. */
      displaced?: DisplacedAppointment[];
    };

export type ActionFailure = Extract<ActionResult, { ok: false }>;

export function invalid(error: z.ZodError): ActionFailure {
  return { ok: false, message: "Vérifiez les champs signalés.", errors: fieldErrors(error) };
}

/** Traduit les refus attendus en réponse ; toute autre erreur remonte. */
export async function attempt<Data extends object>(
  work: () => Promise<Data | void>,
): Promise<ActionResult<Data>> {
  try {
    const data = await work();
    return { ok: true, ...data } as ActionResult<Data>;
  } catch (error) {
    if (error instanceof BookingError) return { ok: false, message: salonMessage(error.code) };
    if (error instanceof ImpactError) {
      return { ok: false, message: error.message, displaced: error.appointments };
    }
    if (error instanceof SalonError) {
      const errors = error.field ? { [error.field]: error.message } : undefined;
      return { ok: false, message: error.message, errors };
    }
    throw error;
  }
}

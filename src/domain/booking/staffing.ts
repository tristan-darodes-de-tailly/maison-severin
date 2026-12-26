/** Questions que pose l'espace salon : un rendez-vous déjà pris tient-il encore ? */
import { MINUTE } from "@/lib/time";
import { findRefusal } from "./engine";
import type { SalonPlanning, SlotRefusal } from "./types";

/** Rendez-vous déjà attribué, instants en millisecondes. */
export interface PlacedAppointment {
  stylistId: string;
  serviceIds: readonly string[];
  start: number;
  /** Fin d'occupation, battement compris. */
  blockedUntil: number;
}

/** La même présence, agenda vide. */
export function withoutAppointments(planning: SalonPlanning): SalonPlanning {
  return {
    ...planning,
    stylists: planning.stylists.map((stylist) => ({ ...stylist, appointments: [] })),
  };
}

/**
 * Le coiffeur déjà prévu garde le rendez-vous même si, depuis, la prestation a
 * quitté le catalogue ou sa liste.
 */
export function withKeptSkills(
  planning: SalonPlanning,
  stylistId: string,
  serviceIds: readonly string[],
): SalonPlanning {
  return {
    ...planning,
    stylists: planning.stylists.map((stylist) =>
      stylist.id === stylistId
        ? { ...stylist, serviceIds: [...stylist.serviceIds, ...serviceIds] }
        : stylist,
    ),
  };
}

/**
 * Pourquoi un rendez-vous à venir ne tient plus dans les horaires, les congés
 * ou les fermetures actuels ; `null` si tout va bien. Les chevauchements sont
 * laissés de côté : la base les interdit déjà.
 */
export function findMisplacement(
  planning: SalonPlanning,
  appointment: PlacedAppointment,
  now: Date,
): SlotRefusal | null {
  return findRefusal(
    withoutAppointments(planning),
    {
      serviceIds: appointment.serviceIds,
      blockedMinutes: Math.round((appointment.blockedUntil - appointment.start) / MINUTE),
      stylistId: appointment.stylistId,
    },
    new Date(appointment.start),
    now,
    "salon",
  );
}

import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/db";
import { getSalon } from "../salon/public-data";
import { canClientChange, findByManageToken } from "./service";

/** Ce que la personne peut encore faire de son rendez-vous. */
export type AppointmentPhase =
  /** Déplaçable et annulable en ligne. */
  | "open"
  /** À venir, mais la limite fixée par le salon est passée. */
  | "locked"
  | "past"
  | "cancelled";

/**
 * Rendez-vous désigné par son lien personnel, prêt à afficher. Le jeton inconnu
 * a déjà reçu un 404 dans `proxy.ts` ; `notFound` couvre une suppression entre-temps.
 */
export const getAppointmentByToken = cache(async (token: string) => {
  // La phase dépend de l'heure courante : jamais pendant un prérendu.
  await connection();
  const [appointment, salon] = await Promise.all([findByManageToken(db(), token), getSalon()]);
  if (!appointment) notFound();

  const now = new Date();
  const phase: AppointmentPhase =
    appointment.status === "cancelled"
      ? "cancelled"
      : appointment.status !== "confirmed" || appointment.startsAt <= now
        ? "past"
        : canClientChange(appointment, salon, now)
          ? "open"
          : "locked";
  return { appointment, salon, phase };
});

export type AppointmentView = Awaited<ReturnType<typeof getAppointmentByToken>>["appointment"];

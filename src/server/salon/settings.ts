/** Réglages du salon : coordonnées, règles de réservation, heures d'ouverture. */
import { asc } from "drizzle-orm";
import type { Database, Executor } from "@/db";
import { openingHours, salonSettings } from "@/db/schema";
import type { WeeklyRange } from "@/domain/booking";
import { changeStaffing, type ChangeOptions } from "./impact";

export interface SalonIdentity {
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface BookingRulesInput {
  slotStepMinutes: number;
  minNoticeMinutes: number;
  horizonDays: number;
  cancellationLimitMinutes: number;
}

export async function saveSalonSettings(
  database: Database,
  values: SalonIdentity | BookingRulesInput,
): Promise<void> {
  // Une seule ligne, garantie par une contrainte.
  await database.update(salonSettings).set(values);
}

export function getOpeningHours(database: Executor) {
  return database
    .select()
    .from(openingHours)
    .orderBy(asc(openingHours.weekday), asc(openingHours.startMinute));
}

/** Remplace la semaine d'ouverture. Elle borne les horaires de toute l'équipe. */
export function saveOpeningHours(
  database: Database,
  ranges: WeeklyRange[],
  options: ChangeOptions = {},
): Promise<void> {
  return changeStaffing(database, options, async (transaction) => {
    await transaction.delete(openingHours);
    if (ranges.length > 0) await transaction.insert(openingHours).values(ranges);
  });
}

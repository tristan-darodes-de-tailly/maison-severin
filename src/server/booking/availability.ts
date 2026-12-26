/** Disponibilités lues par les écrans de réservation. */
import { and, eq, inArray } from "drizzle-orm";
import type { Executor } from "@/db";
import { services, type Service } from "@/db/schema";
import {
  computeAvailability,
  computeDaySlots,
  findNextSlot,
  sumServices,
  type DayAvailability,
  type Slot,
  type SlotRequest,
} from "@/domain/booking";
import { addDays, daysBetween, localDateOf, type LocalDate } from "@/lib/time";
import { BookingError } from "./errors";
import { loadPlanning, loadSettings } from "./planning";

/** Un mois affiché en semaines entières tient dans six semaines. */
const MAX_RANGE_DAYS = 62;

export interface AvailabilityQuery {
  serviceIds: string[];
  /** `null` : sans préférence. */
  stylistId: string | null;
}

/** Prestations actives, dans l'ordre demandé. Refuse la demande s'il en manque une. */
export async function loadActiveServices(
  database: Executor,
  serviceIds: readonly string[],
): Promise<Service[]> {
  const rows = await database
    .select()
    .from(services)
    .where(and(inArray(services.id, [...serviceIds]), eq(services.active, true)));
  return serviceIds.map((id) => {
    const service = rows.find((row) => row.id === id);
    if (!service) throw new BookingError("service_unavailable");
    return service;
  });
}

async function toSlotRequest(database: Executor, query: AvailabilityQuery): Promise<SlotRequest> {
  const selected = await loadActiveServices(database, query.serviceIds);
  return { ...query, blockedMinutes: sumServices(selected).blockedMinutes };
}

export async function getDaySlots(
  database: Executor,
  query: AvailabilityQuery & { date: LocalDate },
  now = new Date(),
): Promise<Slot[]> {
  const settings = await loadSettings(database);
  const [request, planning] = await Promise.all([
    toSlotRequest(database, query),
    loadPlanning(database, settings, { from: query.date, to: query.date }),
  ]);
  return computeDaySlots(planning, request, query.date, now);
}

export async function getAvailableDays(
  database: Executor,
  query: AvailabilityQuery & { from: LocalDate; to: LocalDate },
  now = new Date(),
): Promise<DayAvailability[]> {
  if (daysBetween(query.from, query.to) > MAX_RANGE_DAYS) {
    throw new RangeError(`Pas plus de ${MAX_RANGE_DAYS} jours à la fois.`);
  }
  const settings = await loadSettings(database);
  const [request, planning] = await Promise.all([
    toSlotRequest(database, query),
    loadPlanning(database, settings, query),
  ]);
  return computeAvailability(planning, request, query.from, query.to, now);
}

export async function getNextSlot(
  database: Executor,
  query: AvailabilityQuery,
  now = new Date(),
): Promise<Slot | null> {
  const settings = await loadSettings(database);
  const today = localDateOf(now, settings.timeZone);
  const [request, planning] = await Promise.all([
    toSlotRequest(database, query),
    loadPlanning(database, settings, { from: today, to: addDays(today, settings.horizonDays) }),
  ]);
  return findNextSlot(planning, request, today, now);
}

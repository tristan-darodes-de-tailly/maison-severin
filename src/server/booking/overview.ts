/** Vue d'ensemble d'une journée pour la réglette de l'accueil. */
import { asc, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { stylists } from "@/db/schema";
import {
  computeDaySlots,
  contains,
  freeIntervals,
  presentIntervals,
  rangesOn,
  type SalonPlanning,
} from "@/domain/booking";
import { addDays, localDateOf, MINUTE, type LocalDate } from "@/lib/time";
import { loadPlanning, loadSettings } from "./planning";

/** Durée type qui définit un « créneau » sur la réglette. */
const SAMPLE_MINUTES = 30;
const SEARCH_DAYS = 14;

export type StepState = "free" | "busy" | "away";

export interface DayOverview {
  date: LocalDate;
  isToday: boolean;
  opensAt: Date;
  closesAt: Date;
  /** Instants de chaque pas de la réglette. */
  steps: Date[];
  stylists: {
    slug: string;
    firstName: string;
    states: StepState[];
    slotCount: number;
    firstSlot: Date | null;
  }[];
}

function describeDay(
  planning: SalonPlanning,
  team: { id: string; slug: string; firstName: string }[],
  date: LocalDate,
  now: Date,
): DayOverview | null {
  const { rules } = planning;
  const opening = rangesOn(date, planning.openingHours, rules.timeZone);
  if (opening.length === 0) return null;

  const start = opening[0].start;
  const end = opening[opening.length - 1].end;
  const size = rules.slotStepMinutes * MINUTE;
  const steps = Array.from({ length: Math.floor((end - start) / size) }, (_, index) => {
    const time = start + index * size;
    return { start: time, end: time + size };
  });
  const earliest = now.getTime() + rules.minNoticeMinutes * MINUTE;

  const rows = team.flatMap(({ id, slug, firstName }) => {
    const stylist = planning.stylists.find((candidate) => candidate.id === id);
    if (!stylist) return [];
    const present = presentIntervals(planning, stylist, date);
    // Un trou trop court pour la durée type n'est pas annoncé comme libre.
    const free = freeIntervals(planning, stylist, date)
      .map(({ start: from, end: to }) => ({ start: Math.max(from, earliest), end: to }))
      .filter(({ start: from, end: to }) => to - from >= SAMPLE_MINUTES * MINUTE);
    const slots = computeDaySlots(
      planning,
      { serviceIds: stylist.serviceIds.slice(0, 1), blockedMinutes: SAMPLE_MINUTES, stylistId: id },
      date,
      now,
    );
    const states = steps.map((step): StepState => {
      if (!present.some((interval) => contains(interval, step))) return "away";
      return free.some((interval) => contains(interval, step)) ? "free" : "busy";
    });
    return [{ slug, firstName, states, slotCount: slots.length, firstSlot: slots[0]?.start ?? null }];
  });
  if (rows.every((row) => row.slotCount === 0)) return null;

  return {
    date,
    isToday: date === localDateOf(now, rules.timeZone),
    opensAt: new Date(start),
    closesAt: new Date(end),
    steps: steps.map((step) => new Date(step.start)),
    stylists: rows,
  };
}

/** Premier jour, à partir d'aujourd'hui, où il reste au moins un créneau. */
export async function getNextOpenDay(
  database: Database,
  now = new Date(),
): Promise<DayOverview | null> {
  const settings = await loadSettings(database);
  const today = localDateOf(now, settings.timeZone);
  const last = addDays(today, Math.min(SEARCH_DAYS, settings.horizonDays));
  const [planning, team] = await Promise.all([
    loadPlanning(database, settings, { from: today, to: last }),
    database
      .select({ id: stylists.id, slug: stylists.slug, firstName: stylists.firstName })
      .from(stylists)
      .where(eq(stylists.active, true))
      .orderBy(asc(stylists.position)),
  ]);
  for (let date = today; date <= last; date = addDays(date, 1)) {
    const overview = describeDay(planning, team, date, now);
    if (overview) return overview;
  }
  return null;
}

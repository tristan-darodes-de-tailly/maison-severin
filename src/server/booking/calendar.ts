/**
 * Calendrier du sélecteur d'horaire : tous les créneaux, du jour même à
 * l'horizon, pour toute l'équipe. L'écran le reçoit en une fois ; changer de
 * jour ou de coiffeur ne demande ensuite aucun aller-retour.
 *
 * Coiffeurs désignés par leur identifiant d'adresse (`slug`), heures en minutes
 * locales : c'est la forme que l'écran affiche et renvoie.
 */
import { asc, eq } from "drizzle-orm";
import type { Executor } from "@/db";
import { stylists, type Appointment } from "@/db/schema";
import { computeCalendar, sumServices, type CalendarDay } from "@/domain/booking";
import { addDays, localDateOf, toLocal, type LocalDate } from "@/lib/time";
import { loadActiveServices } from "./availability";
import { loadPlanning, loadSettings } from "./planning";
import { loadReschedulePlan } from "./reschedule-plan";

export interface CalendarSlot {
  /** Minutes depuis minuit, heure du salon. */
  minutes: number;
  /** Coiffeurs libres à cette heure. */
  stylists: string[];
}

export interface BookingCalendarDay {
  date: LocalDate;
  isOpen: boolean;
  /** Coiffeurs qualifiés qui travaillent ce jour-là, complets ou non. */
  present: string[];
  slots: CalendarSlot[];
}

export interface BookingCalendar {
  days: BookingCalendarDay[];
}

async function toScreen(database: Executor, days: CalendarDay[], timeZone: string) {
  const team = await database
    .select({ id: stylists.id, slug: stylists.slug })
    .from(stylists)
    .where(eq(stylists.active, true))
    .orderBy(asc(stylists.position));
  const slugs = new Map(team.map(({ id, slug }) => [id, slug]));
  const toSlugs = (ids: string[]) => ids.flatMap((id) => slugs.get(id) ?? []);
  return {
    days: days.map(({ date, isOpen, presentIds, slots }) => ({
      date,
      isOpen,
      present: toSlugs(presentIds),
      slots: slots.map(({ start, stylistIds }) => ({
        minutes: toLocal(start, timeZone).minutes,
        stylists: toSlugs(stylistIds),
      })),
    })),
  };
}

/** Créneaux d'un nouveau rendez-vous. */
export async function getBookingCalendar(
  database: Executor,
  serviceIds: string[],
  now = new Date(),
): Promise<BookingCalendar> {
  const settings = await loadSettings(database);
  const today = localDateOf(now, settings.timeZone);
  const [services, planning] = await Promise.all([
    loadActiveServices(database, serviceIds),
    loadPlanning(database, settings, { from: today, to: addDays(today, settings.horizonDays) }),
  ]);
  const { blockedMinutes } = sumServices(services);
  const days = computeCalendar(planning, { serviceIds, blockedMinutes, stylistId: null }, now);
  return toScreen(database, days, settings.timeZone);
}

/** Créneaux où un rendez-vous existant peut être déplacé. */
export async function getRescheduleCalendar(
  database: Executor,
  appointment: Pick<Appointment, "id" | "stylistId">,
  now = new Date(),
): Promise<BookingCalendar> {
  const settings = await loadSettings(database);
  const today = localDateOf(now, settings.timeZone);
  const { serviceIds, totals, planning } = await loadReschedulePlan(
    database,
    settings,
    appointment,
    { from: today, to: addDays(today, settings.horizonDays) },
  );
  const request = { serviceIds, blockedMinutes: totals.blockedMinutes, stylistId: null };
  return toScreen(database, computeCalendar(planning, request, now), settings.timeZone);
}

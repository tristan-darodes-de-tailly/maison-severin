/** Lecture du calendrier pour un coiffeur donné, ou pour toute l'équipe. */
import { ANY_STYLIST } from "@/lib/booking-draft";
import type { LocalDate } from "@/lib/time";
import type { BookingCalendar, BookingCalendarDay } from "@/server/booking/calendar";

export type DayStatus = "free" | "full" | "absent" | "closed";

export interface DayView {
  date: LocalDate;
  status: DayStatus;
  /** Heures de début libres, en minutes depuis minuit. */
  times: number[];
}

export const DAY_STATUS_LABEL: Record<Exclude<DayStatus, "free">, string> = {
  full: "complet",
  absent: "repos",
  closed: "fermé",
};

function viewDay(day: BookingCalendarDay, stylist: string): DayView {
  const isAny = stylist === ANY_STYLIST;
  const times = day.slots
    .filter((slot) => isAny || slot.stylists.includes(stylist))
    .map((slot) => slot.minutes);
  const isPresent = isAny ? day.present.length > 0 : day.present.includes(stylist);
  const status =
    times.length > 0 ? "free" : !day.isOpen ? "closed" : isPresent ? "full" : "absent";
  return { date: day.date, status, times };
}

export function viewCalendar(calendar: BookingCalendar, stylist: string): DayView[] {
  return calendar.days.map((day) => viewDay(day, stylist));
}

export function firstFree(days: readonly DayView[]): { date: LocalDate; minutes: number } | null {
  const day = days.find((candidate) => candidate.status === "free");
  return day ? { date: day.date, minutes: day.times[0] } : null;
}

export interface DayPart {
  name: string;
  times: number[];
}

/** Matin, après-midi et soirée, sans les parties vides. */
export function splitDay(times: readonly number[]): DayPart[] {
  const noon = 12 * 60;
  const evening = 18 * 60;
  return [
    { name: "Matin", times: times.filter((time) => time < noon) },
    { name: "Après-midi", times: times.filter((time) => time >= noon && time < evening) },
    { name: "Soirée", times: times.filter((time) => time >= evening) },
  ].filter((part) => part.times.length > 0);
}

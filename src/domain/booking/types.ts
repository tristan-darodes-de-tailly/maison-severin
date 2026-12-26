import type { LocalDate, Weekday } from "@/lib/time";
import type { Interval } from "./intervals";

/** Plage récurrente d'un jour de semaine, en minutes locales depuis minuit. */
export interface WeeklyRange {
  weekday: Weekday;
  startMinute: number;
  endMinute: number;
}

export interface BookingRules {
  timeZone: string;
  /** Pas de la grille des créneaux. Diviseur de 60. */
  slotStepMinutes: number;
  /** Délai minimal entre maintenant et le début du rendez-vous. */
  minNoticeMinutes: number;
  /** Nombre de jours, après aujourd'hui, ouverts à la réservation. */
  horizonDays: number;
}

export interface StylistPlanning {
  id: string;
  /** Rang d'affichage ; départage les coiffeurs à charge égale. */
  position: number;
  /** Prestations réalisées par ce coiffeur. */
  serviceIds: readonly string[];
  /** Plages travaillées. Les pauses sont les trous entre deux plages. */
  workingHours: readonly WeeklyRange[];
  /** Congés, absences et pauses exceptionnelles. */
  absences: readonly Interval[];
  /** Rendez-vous non annulés, battement compris. */
  appointments: readonly Interval[];
}

/** Photographie de tout ce qui détermine les disponibilités du salon. */
export interface SalonPlanning {
  rules: BookingRules;
  openingHours: readonly WeeklyRange[];
  /** Fermetures exceptionnelles, valables pour toute l'équipe. */
  closures: readonly Interval[];
  stylists: readonly StylistPlanning[];
}

export interface SlotRequest {
  serviceIds: readonly string[];
  /** Temps occupé à l'agenda : durées et battements cumulés. */
  blockedMinutes: number;
  /** `null` : sans préférence. */
  stylistId: string | null;
}

export interface Slot {
  start: Date;
  /** Coiffeurs libres à cet instant, dans l'ordre d'affichage. */
  stylistIds: string[];
}

export interface DayAvailability {
  date: LocalDate;
  slotCount: number;
}

/** Une journée du sélecteur : ses créneaux, et de quoi expliquer leur absence. */
export interface CalendarDay {
  date: LocalDate;
  /** Faux un jour de fermeture, habituelle ou exceptionnelle. */
  isOpen: boolean;
  /** Coiffeurs qualifiés qui travaillent ce jour-là, complets ou non. */
  presentIds: string[];
  slots: Slot[];
}

export type SlotRefusal =
  | "unknown_stylist"
  | "not_qualified"
  | "too_soon"
  | "too_far"
  | "off_grid"
  | "salon_closed"
  | "outside_hours"
  | "stylist_absent"
  | "slot_taken";

/**
 * Règles levées quand c'est le salon qui saisit : au téléphone, le délai
 * minimal, l'horizon et la grille ne s'appliquent pas.
 */
export type BookingChannel = "client" | "salon";

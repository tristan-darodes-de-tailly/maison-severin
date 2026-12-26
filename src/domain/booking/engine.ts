/**
 * Moteur de créneaux : fonctions pures, sans accès à la base ni à l'horloge.
 *
 * Deux entrées complémentaires :
 * - `computeDaySlots` énumère les créneaux d'une journée ;
 * - `findRefusal` dit si un instant précis est réservable, et sinon pourquoi.
 * Un test vérifie que les deux s'accordent sur toute la grille.
 */
import {
  addDays,
  dayBounds,
  daysBetween,
  fromLocal,
  localDateOf,
  MINUTE,
  toLocal,
  weekdayOf,
  type LocalDate,
} from "@/lib/time";
import { contains, intersect, merge, overlaps, subtract, type Interval } from "./intervals";
import type {
  BookingChannel,
  BookingRules,
  CalendarDay,
  DayAvailability,
  SalonPlanning,
  Slot,
  SlotRefusal,
  SlotRequest,
  StylistPlanning,
  WeeklyRange,
} from "./types";

/** Transpose les plages d'un jour de semaine en instants pour une date. */
export function rangesOn(
  date: LocalDate,
  ranges: readonly WeeklyRange[],
  timeZone: string,
): Interval[] {
  const weekday = weekdayOf(date);
  return merge(
    ranges
      .filter((range) => range.weekday === weekday)
      .map((range) => ({
        start: fromLocal(date, range.startMinute, timeZone).getTime(),
        end: fromLocal(date, range.endMinute, timeZone).getTime(),
      })),
  );
}

/** Présence théorique : horaires du coiffeur, dans les heures d'ouverture. */
function scheduledIntervals(
  planning: SalonPlanning,
  stylist: StylistPlanning,
  date: LocalDate,
): Interval[] {
  const { timeZone } = planning.rules;
  return intersect(
    rangesOn(date, stylist.workingHours, timeZone),
    rangesOn(date, planning.openingHours, timeZone),
  );
}

/** Présence réelle : sans les fermetures ni les absences. */
export function presentIntervals(
  planning: SalonPlanning,
  stylist: StylistPlanning,
  date: LocalDate,
): Interval[] {
  return subtract(scheduledIntervals(planning, stylist, date), [
    ...planning.closures,
    ...stylist.absences,
  ]);
}

/** Temps encore libre à l'agenda d'un coiffeur. */
export function freeIntervals(
  planning: SalonPlanning,
  stylist: StylistPlanning,
  date: LocalDate,
): Interval[] {
  return subtract(presentIntervals(planning, stylist, date), stylist.appointments);
}

function performsAll(stylist: StylistPlanning, serviceIds: readonly string[]): boolean {
  return serviceIds.length > 0 && serviceIds.every((id) => stylist.serviceIds.includes(id));
}

function byPosition(a: StylistPlanning, b: StylistPlanning): number {
  return a.position - b.position || a.id.localeCompare(b.id);
}

/** Coiffeurs capables de réaliser toute la demande, dans l'ordre d'affichage. */
export function eligibleStylists(planning: SalonPlanning, request: SlotRequest): StylistPlanning[] {
  return planning.stylists
    .filter((stylist) => request.stylistId === null || stylist.id === request.stylistId)
    .filter((stylist) => performsAll(stylist, request.serviceIds))
    .sort(byPosition);
}

function isWithinHorizon(date: LocalDate, now: Date, rules: BookingRules): boolean {
  const distance = daysBetween(localDateOf(now, rules.timeZone), date);
  return distance >= 0 && distance <= rules.horizonDays;
}

function assertValid(request: SlotRequest): void {
  if (!Number.isInteger(request.blockedMinutes) || request.blockedMinutes <= 0) {
    throw new RangeError("La durée demandée doit être un nombre entier de minutes, positif.");
  }
}

/** Créneaux réservables en ligne pour une date, triés par heure. */
export function computeDaySlots(
  planning: SalonPlanning,
  request: SlotRequest,
  date: LocalDate,
  now: Date,
): Slot[] {
  assertValid(request);
  const { rules } = planning;
  if (!isWithinHorizon(date, now, rules)) return [];

  const step = rules.slotStepMinutes;
  const duration = request.blockedMinutes * MINUTE;
  const earliest = now.getTime() + rules.minNoticeMinutes * MINUTE;
  const slots = new Map<number, string[]>();

  for (const stylist of eligibleStylists(planning, request)) {
    for (const free of freeIntervals(planning, stylist, date)) {
      const intoStep = toLocal(free.start, rules.timeZone).minutes % step;
      const wait = intoStep === 0 ? 0 : step - intoStep;
      for (
        let start = Math.floor(free.start / MINUTE) * MINUTE + wait * MINUTE;
        start + duration <= free.end;
        start += step * MINUTE
      ) {
        if (start < earliest || start < free.start) continue;
        const stylistIds = slots.get(start);
        if (stylistIds) stylistIds.push(stylist.id);
        else slots.set(start, [stylist.id]);
      }
    }
  }

  return [...slots]
    .sort(([a], [b]) => a - b)
    .map(([start, stylistIds]) => ({ start: new Date(start), stylistIds }));
}

/** Nombre de créneaux pour chaque jour de `from` à `to` inclus (calendrier). */
export function computeAvailability(
  planning: SalonPlanning,
  request: SlotRequest,
  from: LocalDate,
  to: LocalDate,
  now: Date,
): DayAvailability[] {
  const days: DayAvailability[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push({ date, slotCount: computeDaySlots(planning, request, date, now).length });
  }
  return days;
}

/**
 * Toutes les journées réservables, d'aujourd'hui à l'horizon, avec leurs
 * créneaux. Un jour sans créneau dit s'il est fermé, sans coiffeur ou complet.
 */
export function computeCalendar(
  planning: SalonPlanning,
  request: SlotRequest,
  now: Date,
): CalendarDay[] {
  const { rules } = planning;
  const today = localDateOf(now, rules.timeZone);
  const team = eligibleStylists(planning, request);
  return Array.from({ length: rules.horizonDays + 1 }, (_, index) => {
    const date = addDays(today, index);
    const opening = rangesOn(date, planning.openingHours, rules.timeZone);
    return {
      date,
      isOpen: subtract(opening, planning.closures).length > 0,
      presentIds: team
        .filter((stylist) => presentIntervals(planning, stylist, date).length > 0)
        .map((stylist) => stylist.id),
      slots: computeDaySlots(planning, request, date, now),
    };
  });
}

/** Premier créneau à partir d'une date, ou `null` jusqu'à l'horizon. */
export function findNextSlot(
  planning: SalonPlanning,
  request: SlotRequest,
  from: LocalDate,
  now: Date,
): Slot | null {
  const today = localDateOf(now, planning.rules.timeZone);
  const last = addDays(today, planning.rules.horizonDays);
  for (let date = from < today ? today : from; date <= last; date = addDays(date, 1)) {
    const [first] = computeDaySlots(planning, request, date, now);
    if (first) return first;
  }
  return null;
}

/**
 * Vérifie un instant précis pour un coiffeur précis. Renvoie `null` si le
 * rendez-vous est possible, sinon la première raison qui s'y oppose.
 */
export function findRefusal(
  planning: SalonPlanning,
  request: Omit<SlotRequest, "stylistId"> & { stylistId: string },
  start: Date,
  now: Date,
  channel: BookingChannel = "client",
): SlotRefusal | null {
  assertValid(request);
  const { rules } = planning;
  const stylist = planning.stylists.find((candidate) => candidate.id === request.stylistId);
  if (!stylist) return "unknown_stylist";
  if (!performsAll(stylist, request.serviceIds)) return "not_qualified";

  const local = toLocal(start, rules.timeZone);
  if (channel === "client") {
    if (start.getTime() < now.getTime() + rules.minNoticeMinutes * MINUTE) return "too_soon";
    if (!isWithinHorizon(local.date, now, rules)) return "too_far";
    if (local.minutes % rules.slotStepMinutes !== 0 || start.getTime() % MINUTE !== 0) {
      return "off_grid";
    }
  } else if (local.date < localDateOf(now, rules.timeZone)) {
    // Le salon peut noter une arrivée sans rendez-vous, mais pas réécrire hier.
    return "too_soon";
  }

  const wanted: Interval = {
    start: start.getTime(),
    end: start.getTime() + request.blockedMinutes * MINUTE,
  };
  if (planning.closures.some((closure) => overlaps(closure, wanted))) return "salon_closed";
  if (!scheduledIntervals(planning, stylist, local.date).some((open) => contains(open, wanted))) {
    return "outside_hours";
  }
  if (stylist.absences.some((absence) => overlaps(absence, wanted))) return "stylist_absent";
  if (stylist.appointments.some((appointment) => overlaps(appointment, wanted))) {
    return "slot_taken";
  }
  return null;
}

/** Minutes réservées à l'agenda d'un coiffeur pour une journée locale. */
export function bookedMinutes(
  planning: SalonPlanning,
  stylist: StylistPlanning,
  date: LocalDate,
): number {
  const { start, end } = dayBounds(date, planning.rules.timeZone);
  const day = [{ start: start.getTime(), end: end.getTime() }];
  return (
    intersect(day, stylist.appointments).reduce((sum, busy) => sum + busy.end - busy.start, 0) /
    MINUTE
  );
}

/**
 * « Sans préférence » : parmi les coiffeurs libres, celui qui a le moins de
 * minutes réservées ce jour-là. À égalité, l'ordre d'affichage tranche.
 */
export function leastBusyStylist(
  planning: SalonPlanning,
  stylistIds: readonly string[],
  date: LocalDate,
): string | null {
  const [best] = planning.stylists
    .filter((stylist) => stylistIds.includes(stylist.id))
    .map((stylist) => ({ stylist, load: bookedMinutes(planning, stylist, date) }))
    .sort((a, b) => a.load - b.load || byPosition(a.stylist, b.stylist));
  return best?.stylist.id ?? null;
}

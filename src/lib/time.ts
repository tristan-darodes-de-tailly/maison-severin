/**
 * Conversions entre instants UTC et heures locales du salon.
 *
 * Tout ce qui est stocké ou comparé est un instant ; tout ce qui est réglé par
 * le salon (horaires, dates d'agenda) est une heure locale. Ce module est le
 * seul endroit où l'on passe de l'un à l'autre.
 */

/** Date de calendrier au format `AAAA-MM-JJ`, sans heure ni fuseau. */
export type LocalDate = string;

/** Jour de la semaine ISO : 1 = lundi, 7 = dimanche. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface LocalDateTime {
  date: LocalDate;
  /** Minutes écoulées depuis minuit à l'horloge murale (0 à 1439). */
  minutes: number;
  weekday: Weekday;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const SALON_TIME_ZONE = "Europe/Paris";

const formatters = new Map<string, Intl.DateTimeFormat>();

function wallClockFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Lit l'horloge murale et la renvoie comme si elle était en UTC. */
function wallClockAsUtc(instant: number, timeZone: string): number {
  const fields: Record<string, number> = {};
  for (const part of wallClockFormatter(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") fields[part.type] = Number(part.value);
  }
  return Date.UTC(
    fields.year,
    fields.month - 1,
    fields.day,
    fields.hour,
    fields.minute,
    fields.second,
  );
}

function offsetAt(instant: number, timeZone: string): number {
  const wholeSecond = Math.floor(instant / 1000) * 1000;
  return wallClockAsUtc(wholeSecond, timeZone) - wholeSecond;
}

function dateFromUtc(utc: number): LocalDate {
  return new Date(utc).toISOString().slice(0, 10);
}

function utcMidnight(date: LocalDate): number {
  const time = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(time) || dateFromUtc(time) !== date) {
    throw new RangeError(`Date invalide : ${date}`);
  }
  return time;
}

export function isLocalDate(value: string): value is LocalDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && dateFromUtc(time) === value;
}

export function weekdayOf(date: LocalDate): Weekday {
  return (new Date(utcMidnight(date)).getUTCDay() || 7) as Weekday;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return dateFromUtc(utcMidnight(date) + days * DAY);
}

/** Nombre de jours de calendrier de `from` à `to` (négatif si `to` précède). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY);
}

export function toLocal(instant: Date | number, timeZone = SALON_TIME_ZONE): LocalDateTime {
  const wall = wallClockAsUtc(Number(instant), timeZone);
  const date = dateFromUtc(wall);
  return {
    date,
    minutes: Math.floor((wall - utcMidnight(date)) / MINUTE),
    weekday: weekdayOf(date),
  };
}

export function localDateOf(instant: Date | number, timeZone = SALON_TIME_ZONE): LocalDate {
  return toLocal(instant, timeZone).date;
}

/**
 * Convertit une heure locale en instant. `minutes` peut valoir 1440 pour
 * désigner la fin de journée.
 *
 * Changements d'heure :
 * - une heure qui existe deux fois (octobre) désigne la première occurrence ;
 * - une heure qui n'existe pas (mars) est ramenée à l'instant du changement,
 *   si bien qu'une plage locale garde exactement les heures qui existent.
 */
export function fromLocal(
  date: LocalDate,
  minutes: number,
  timeZone = SALON_TIME_ZONE,
): Date {
  const wall = utcMidnight(date) + minutes * MINUTE;
  const offsetBefore = offsetAt(wall - DAY, timeZone);
  const offsetAfter = offsetAt(wall + DAY, timeZone);

  const matches = [wall - offsetBefore, wall - offsetAfter]
    .filter((instant) => wallClockAsUtc(instant, timeZone) === wall)
    .sort((a, b) => a - b);
  if (matches.length > 0) return new Date(matches[0]);

  // L'horloge a sauté cette heure : on cherche l'instant du saut.
  let low = wall - Math.max(offsetBefore, offsetAfter);
  let high = wall - Math.min(offsetBefore, offsetAfter);
  while (high - low > MINUTE) {
    const middle = low + Math.floor((high - low) / 2 / MINUTE) * MINUTE;
    if (offsetAt(middle, timeZone) === offsetBefore) low = middle;
    else high = middle;
  }
  return new Date(high);
}

/** Instants de début et de fin d'une journée locale (23, 24 ou 25 heures). */
export function dayBounds(date: LocalDate, timeZone = SALON_TIME_ZONE): { start: Date; end: Date } {
  return { start: fromLocal(date, 0, timeZone), end: fromLocal(addDays(date, 1), 0, timeZone) };
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MINUTE);
}

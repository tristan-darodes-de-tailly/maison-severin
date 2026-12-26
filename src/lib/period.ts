/** Périodes du tableau de bord, en dates de calendrier. */
import { addDays, daysBetween, type LocalDate } from "./time";

export const PERIODS = ["mois", "mois-dernier", "30-jours"] as const;
export type PeriodKey = (typeof PERIODS)[number];

export interface DateRange {
  from: LocalDate;
  /** Dernier jour, compris. */
  to: LocalDate;
}

export interface Period extends DateRange {
  key: PeriodKey;
  /** Période de même longueur qui précède, pour comparer ce qui est comparable. */
  previous: DateRange;
}

export function readPeriod(value: unknown): PeriodKey {
  return PERIODS.find((key) => key === value) ?? "mois";
}

const startOfMonth = (date: LocalDate): LocalDate => `${date.slice(0, 7)}-01`;
const endOfMonth = (date: LocalDate): LocalDate =>
  addDays(startOfMonth(addDays(startOfMonth(date), 31)), -1);
const previousMonth = (date: LocalDate): LocalDate => startOfMonth(addDays(startOfMonth(date), -1));

/**
 * Le mois en cours s'arrête à aujourd'hui et se compare aux mêmes jours du
 * mois précédent, sans jamais dépasser la fin de celui-ci.
 */
export function periodOf(key: PeriodKey, today: LocalDate): Period {
  if (key === "30-jours") {
    const from = addDays(today, -29);
    return { key, from, to: today, previous: { from: addDays(from, -30), to: addDays(from, -1) } };
  }
  if (key === "mois-dernier") {
    const from = previousMonth(today);
    const before = previousMonth(from);
    return { key, from, to: endOfMonth(from), previous: { from: before, to: endOfMonth(before) } };
  }
  const from = startOfMonth(today);
  const before = previousMonth(today);
  const sameDay = addDays(before, daysBetween(from, today));
  const last = endOfMonth(before);
  return { key, from, to: today, previous: { from: before, to: sameDay < last ? sameDay : last } };
}

export { endOfMonth };

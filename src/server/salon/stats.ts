/**
 * Chiffres du tableau de bord.
 *
 * Définitions, les mêmes partout :
 * - chiffre d'affaires : total des rendez-vous honorés, au prix du jour de la
 *   réservation ;
 * - remplissage : temps réservé (battement compris, annulations exclues) sur
 *   temps de présence, congés et fermetures déduits. Les horaires sont ceux
 *   d'aujourd'hui : une semaine passée n'a pas gardé les siens ;
 * - non honorés : part des rendez-vous pointés où personne n'est venu ;
 * - nouveaux clients : fiches créées pendant la période.
 */
import { and, asc, count, eq, gte, lt, min, ne } from "drizzle-orm";
import type { Database } from "@/db";
import {
  appointmentLines,
  appointments,
  customers,
  serviceCategories,
  services,
  stylists,
  type SalonSettings,
} from "@/db/schema";
import { intersect, presentIntervals, type Interval, type SalonPlanning } from "@/domain/booking";
import { startOfWeek } from "@/lib/agenda-link";
import { groupBy } from "@/lib/group-by";
import { endOfMonth, periodOf, type DateRange, type Period, type PeriodKey } from "@/lib/period";
import { addDays, dayBounds, daysBetween, localDateOf, weekdayOf, type LocalDate, type Weekday } from "@/lib/time";
import { loadPlanning, loadSettings } from "../booking/planning";

const instantsOf = ({ from, to }: DateRange, { timeZone }: SalonSettings) => ({
  start: dayBounds(from, timeZone).start,
  end: dayBounds(to, timeZone).end,
});

const datesOf = ({ from, to }: DateRange): LocalDate[] =>
  Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));

/** Temps réservé et temps de présence, qui s'additionnent avant de se diviser. */
interface Occupancy {
  booked: number;
  present: number;
}

const rateOf = ({ booked, present }: Occupancy): number | null =>
  present > 0 ? booked / present : null;

const lengthOf = (intervals: Interval[]) =>
  intervals.reduce((sum, { start, end }) => sum + end - start, 0);

const sumOf = (parts: Occupancy[]): Occupancy => ({
  booked: parts.reduce((sum, part) => sum + part.booked, 0),
  present: parts.reduce((sum, part) => sum + part.present, 0),
});

/** Occupation de chaque coiffeur, jour par jour. */
function occupancyByDay(planning: SalonPlanning, range: DateRange) {
  return datesOf(range).flatMap((date) =>
    planning.stylists.map((stylist) => {
      const present = presentIntervals(planning, stylist, date);
      return {
        date,
        weekday: weekdayOf(date),
        stylistId: stylist.id,
        present: lengthOf(present),
        // Un rendez-vous hors horaires ne fait pas dépasser 100 %.
        booked: lengthOf(intersect(present, stylist.appointments)),
      };
    }),
  );
}

interface Figures {
  revenueCents: number;
  completed: number;
  noShows: number;
  /** Part des rendez-vous pointés, de 0 à 1 ; `null` si rien n'est pointé. */
  noShowRate: number | null;
  newCustomers: number;
  occupancyRate: number | null;
}

async function figuresOf(
  database: Database,
  settings: SalonSettings,
  range: DateRange,
): Promise<Figures & { days: ReturnType<typeof occupancyByDay> }> {
  const { start, end } = instantsOf(range, settings);
  const [rows, [created], planning] = await Promise.all([
    database
      .select({ status: appointments.status, priceCents: appointments.totalPriceCents })
      .from(appointments)
      .where(and(gte(appointments.startsAt, start), lt(appointments.startsAt, end))),
    database
      .select({ total: count() })
      .from(customers)
      .where(and(gte(customers.createdAt, start), lt(customers.createdAt, end))),
    loadPlanning(database, settings, range),
  ]);
  const completed = rows.filter(({ status }) => status === "completed");
  const noShows = rows.filter(({ status }) => status === "no_show").length;
  const checked = completed.length + noShows;
  const days = occupancyByDay(planning, range);
  return {
    revenueCents: completed.reduce((sum, { priceCents }) => sum + priceCents, 0),
    completed: completed.length,
    noShows,
    noShowRate: checked > 0 ? noShows / checked : null,
    newCustomers: created.total,
    occupancyRate: rateOf(sumOf(days)),
    days,
  };
}

export interface PeriodReport {
  period: Period;
  figures: Figures;
  /** `null` quand l'historique ne couvre pas toute la période de comparaison. */
  previous: Figures | null;
  /** Reste du mois en cours, déjà à l'agenda. */
  ahead: { count: number; revenueCents: number } | null;
  occupancy: {
    weekdays: Weekday[];
    rows: {
      stylistId: string;
      firstName: string;
      cells: (number | null)[];
      total: number | null;
    }[];
    totals: (number | null)[];
  };
  categories: { id: string; name: string; revenueCents: number; count: number }[];
  services: { id: string; name: string; count: number; revenueCents: number }[];
}

export async function getPeriodReport(
  database: Database,
  key: PeriodKey,
  now = new Date(),
): Promise<PeriodReport> {
  const settings = await loadSettings(database);
  const today = localDateOf(now, settings.timeZone);
  const period = periodOf(key, today);
  const { start, end } = instantsOf(period, settings);
  const monthEnd = dayBounds(endOfMonth(today), settings.timeZone).end;

  const [current, previous, [history], team, ahead, sold] = await Promise.all([
    figuresOf(database, settings, period),
    figuresOf(database, settings, period.previous),
    database.select({ first: min(appointments.startsAt) }).from(appointments),
    database.select().from(stylists).where(eq(stylists.active, true)).orderBy(asc(stylists.position)),
    key === "mois"
      ? database
          .select({ priceCents: appointments.totalPriceCents })
          .from(appointments)
          .where(
            and(
              eq(appointments.status, "confirmed"),
              gte(appointments.startsAt, now),
              lt(appointments.startsAt, monthEnd),
            ),
          )
      : null,
    database
      .select({
        name: appointmentLines.name,
        priceCents: appointmentLines.priceCents,
        serviceId: appointmentLines.serviceId,
        categoryId: serviceCategories.id,
        category: serviceCategories.name,
      })
      .from(appointmentLines)
      .innerJoin(appointments, eq(appointments.id, appointmentLines.appointmentId))
      .leftJoin(services, eq(services.id, appointmentLines.serviceId))
      .leftJoin(serviceCategories, eq(serviceCategories.id, services.categoryId))
      .where(
        and(
          eq(appointments.status, "completed"),
          gte(appointments.startsAt, start),
          lt(appointments.startsAt, end),
        ),
      ),
  ]);

  // Comparer à un mois dont le début n'a pas été enregistré ferait croire à une
  // progression. Trois jours de marge : un mois commence souvent salon fermé.
  const covers =
    history.first !== null &&
    history.first < dayBounds(addDays(period.previous.from, 3), settings.timeZone).start;

  const { days, ...figures } = current;
  const weekdays = [...new Set(days.filter(({ present }) => present > 0).map(({ weekday }) => weekday))].sort();
  const rate = (keep: (day: (typeof days)[number]) => boolean) => rateOf(sumOf(days.filter(keep)));

  const byRevenue = (a: { revenueCents: number }, b: { revenueCents: number }) =>
    b.revenueCents - a.revenueCents;
  const totals = (lines: typeof sold) => ({
    count: lines.length,
    revenueCents: lines.reduce((sum, { priceCents }) => sum + priceCents, 0),
  });

  return {
    period,
    figures,
    previous: covers ? previous : null,
    ahead: ahead && {
      count: ahead.length,
      revenueCents: ahead.reduce((sum, { priceCents }) => sum + priceCents, 0),
    },
    occupancy: {
      weekdays,
      rows: team.map(({ id, firstName }) => ({
        stylistId: id,
        firstName,
        cells: weekdays.map((weekday) => rate((day) => day.stylistId === id && day.weekday === weekday)),
        total: rate((day) => day.stylistId === id),
      })),
      totals: weekdays.map((weekday) => rate((day) => day.weekday === weekday)),
    },
    categories: [...groupBy(sold, ({ categoryId }) => categoryId ?? "retired")]
      .map(([id, lines]) => ({ id, name: lines[0].category ?? "Prestations supprimées", ...totals(lines) }))
      .sort(byRevenue),
    services: [...groupBy(sold, ({ serviceId, name }) => serviceId ?? name)]
      .map(([id, lines]) => ({ id, name: lines[lines.length - 1].name, ...totals(lines) }))
      .sort((a, b) => b.count - a.count || byRevenue(a, b)),
  };
}

const WEEKS_BEHIND = 8;
const WEEKS_AHEAD = 2;

export interface WeekActivity {
  monday: LocalDate;
  isCurrent: boolean;
  /** Rendez-vous tenus ou manqués, donc derrière nous. */
  past: number;
  /** Encore à venir. */
  upcoming: number;
  revenueCents: number;
}

/** Rendez-vous par semaine, annulations exclues : huit passées, deux à venir. */
export async function getWeeklyActivity(
  database: Database,
  now = new Date(),
): Promise<WeekActivity[]> {
  const settings = await loadSettings(database);
  const thisMonday = startOfWeek(localDateOf(now, settings.timeZone));
  const first = addDays(thisMonday, -7 * WEEKS_BEHIND);
  const mondays = Array.from({ length: WEEKS_BEHIND + WEEKS_AHEAD + 1 }, (_, index) => addDays(first, 7 * index));
  const { start, end } = instantsOf({ from: first, to: addDays(mondays[mondays.length - 1], 6) }, settings);
  const rows = await database
    .select({
      status: appointments.status,
      startsAt: appointments.startsAt,
      priceCents: appointments.totalPriceCents,
    })
    .from(appointments)
    .where(
      and(
        ne(appointments.status, "cancelled"),
        gte(appointments.startsAt, start),
        lt(appointments.startsAt, end),
      ),
    );
  const weeks = groupBy(rows, ({ startsAt }) => startOfWeek(localDateOf(startsAt, settings.timeZone)));
  return mondays.map((monday) => {
    const week = weeks.get(monday) ?? [];
    const past = week.filter(({ startsAt }) => startsAt <= now).length;
    return {
      monday,
      isCurrent: monday === thisMonday,
      past,
      upcoming: week.length - past,
      revenueCents: week
        .filter(({ status }) => status === "completed")
        .reduce((sum, { priceCents }) => sum + priceCents, 0),
    };
  });
}

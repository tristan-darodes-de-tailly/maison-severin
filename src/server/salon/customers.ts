/** Fichier client : liste, recherche, fiche et modifications. */
import { and, asc, count, desc, eq, sql, type SQL } from "drizzle-orm";
import type { Database, Executor } from "@/db";
import { appointmentLines, appointments, customers } from "@/db/schema";
import { groupBy } from "@/lib/group-by";
import { DAY } from "@/lib/time";
import type { ContactDetails } from "../booking/customers";
import { SalonError } from "./errors";

export const CUSTOMER_SORTS = ["nom", "derniere-visite", "visites", "nouveaux", "depense"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

const CUSTOMERS_PER_PAGE = 20;

/** `%` et `_` sont des jokers pour LIKE : ici, de simples caractères. */
const contains = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/**
 * Chaque mot doit se trouver dans le nom, le courriel ou le téléphone. Les
 * accents, la casse et les espaces d'un numéro ne comptent pas.
 */
function matches(query: string): SQL | undefined {
  const digits = query.replace(/[\s.\-()]/g, "").replace(/^(\+|00)33/, "0");
  if (/^\+?\d{2,}$/.test(digits)) return sql`${customers.phone} like ${contains(digits)}`;

  const haystack = sql`unaccent(lower(${customers.firstName} || ' ' || ${customers.lastName} || ' ' || coalesce(${customers.email}, '')))`;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  return and(...words.map((word) => sql`${haystack} like unaccent(${contains(word)})`));
}

/** Activité de chaque client, en une passe sur les rendez-vous. */
function activityOf(database: Executor, now: Date) {
  const instant = now.toISOString();
  return database
    .select({
      customerId: appointments.customerId,
      visits: sql<number>`count(*) filter (where ${appointments.status} = 'completed')`
        .mapWith(Number)
        .as("visits"),
      spentCents: sql<number>`coalesce(sum(${appointments.totalPriceCents}) filter (where ${appointments.status} = 'completed'), 0)`
        .mapWith(Number)
        .as("spent_cents"),
      lastVisit: sql<Date | null>`max(${appointments.startsAt}) filter (where ${appointments.status} = 'completed')`
        .mapWith(appointments.startsAt)
        .as("last_visit"),
      nextVisit: sql<Date | null>`min(${appointments.startsAt}) filter (where ${appointments.status} = 'confirmed' and ${appointments.startsAt} > ${instant}::timestamptz)`
        .mapWith(appointments.startsAt)
        .as("next_visit"),
    })
    .from(appointments)
    .groupBy(appointments.customerId)
    .as("activity");
}

export interface CustomerListQuery {
  search: string;
  sort: CustomerSort;
  /** À partir de 1. Ramenée à la dernière page si elle n'existe pas. */
  page: number;
}

export async function listCustomers(
  database: Executor,
  { search, sort, page }: CustomerListQuery,
  now = new Date(),
) {
  const where = search.trim() ? matches(search.trim()) : undefined;
  const [{ total }] = await database.select({ total: count() }).from(customers).where(where);
  const pageCount = Math.max(1, Math.ceil(total / CUSTOMERS_PER_PAGE));
  const current = Math.min(Math.max(1, page), pageCount);

  const activity = activityOf(database, now);
  const byName = [sql`lower(${customers.lastName})`, sql`lower(${customers.firstName})`, customers.id];
  const order = {
    nom: byName,
    "derniere-visite": [sql`${activity.lastVisit} desc nulls last`, ...byName],
    visites: [sql`${activity.visits} desc nulls last`, ...byName],
    nouveaux: [desc(customers.createdAt), customers.id],
    depense: [sql`${activity.spentCents} desc nulls last`, ...byName],
  }[sort];

  const rows = await database
    .select({
      id: customers.id,
      firstName: customers.firstName,
      lastName: customers.lastName,
      phone: customers.phone,
      email: customers.email,
      hasNotes: sql<boolean>`${customers.notes} <> ''`,
      createdAt: customers.createdAt,
      visits: sql<number>`coalesce(${activity.visits}, 0)`.mapWith(Number),
      spentCents: sql<number>`coalesce(${activity.spentCents}, 0)`.mapWith(Number),
      lastVisit: activity.lastVisit,
      nextVisit: activity.nextVisit,
    })
    .from(customers)
    .leftJoin(activity, eq(activity.customerId, customers.id))
    .where(where)
    .orderBy(...order)
    .limit(CUSTOMERS_PER_PAGE)
    .offset((current - 1) * CUSTOMERS_PER_PAGE);
  return { rows, total, page: current, pageCount };
}

export interface CustomerSuggestion {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
}

const SUGGESTION_COLUMNS = {
  id: customers.id,
  firstName: customers.firstName,
  lastName: customers.lastName,
  phone: customers.phone,
  email: customers.email,
};

/** Suggestions pendant la saisie d'un rendez-vous. */
export async function suggestCustomers(
  database: Executor,
  search: string,
): Promise<CustomerSuggestion[]> {
  if (search.trim().length < 2) return [];
  return database
    .select(SUGGESTION_COLUMNS)
    .from(customers)
    .where(matches(search.trim()))
    .orderBy(sql`lower(${customers.lastName})`, sql`lower(${customers.firstName})`)
    .limit(8);
}

export async function findCustomer(
  database: Executor,
  id: string,
): Promise<CustomerSuggestion | null> {
  const [found] = await database.select(SUGGESTION_COLUMNS).from(customers).where(eq(customers.id, id));
  return found ?? null;
}

/** Écart moyen entre deux visites, en jours ; `null` avant la deuxième. */
export function visitInterval(visits: readonly Date[]): number | null {
  if (visits.length < 2) return null;
  const times = visits.map((visit) => visit.getTime());
  return Math.round((Math.max(...times) - Math.min(...times)) / (visits.length - 1) / DAY);
}

export async function getCustomerSheet(database: Executor, id: string, now = new Date()) {
  const customer = await database.query.customers.findFirst({
    where: eq(customers.id, id),
    with: {
      appointments: {
        orderBy: desc(appointments.startsAt),
        with: {
          lines: { orderBy: asc(appointmentLines.position) },
          stylist: { columns: { firstName: true } },
        },
      },
    },
  });
  if (!customer) return null;
  const { appointments: all, ...identity } = customer;
  const isUpcoming = (appointment: (typeof all)[number]) =>
    appointment.status === "confirmed" && appointment.startsAt > now;
  const completed = all.filter(({ status }) => status === "completed");
  const stylistCounts = groupBy(completed, ({ stylist }) => stylist.firstName);
  const [favourite] = [...stylistCounts].sort(([, a], [, b]) => b.length - a.length);
  return {
    ...identity,
    upcoming: all.filter(isUpcoming).reverse(),
    history: all.filter((appointment) => !isUpcoming(appointment)),
    visits: completed.length,
    noShows: all.filter(({ status }) => status === "no_show").length,
    spentCents: completed.reduce((sum, { totalPriceCents }) => sum + totalPriceCents, 0),
    intervalDays: visitInterval(completed.map(({ startsAt }) => startsAt)),
    favouriteStylist: favourite?.[0] ?? null,
  };
}
export type CustomerSheet = NonNullable<Awaited<ReturnType<typeof getCustomerSheet>>>;

const unknownCustomer = () => new SalonError("Cette fiche est introuvable.");

export async function saveCustomerNotes(
  database: Database,
  { id, notes }: { id: string; notes: string },
): Promise<void> {
  const updated = await database
    .update(customers)
    .set({ notes })
    .where(eq(customers.id, id))
    .returning({ id: customers.id });
  if (updated.length === 0) throw unknownCustomer();
}

/** Corrige les coordonnées. Le courriel d'un compte appartient à son titulaire. */
export function saveCustomerDetails(
  database: Database,
  { id, ...details }: ContactDetails & { id: string },
): Promise<void> {
  return database.transaction(async (transaction) => {
    const [customer] = await transaction
      .select()
      .from(customers)
      .where(eq(customers.id, id))
      .for("update");
    if (!customer) throw unknownCustomer();
    if (customer.userId && details.email !== customer.email) {
      throw new SalonError("Ce client a un compte : lui seul change son courriel.", "email");
    }
    await transaction.update(customers).set(details).where(eq(customers.id, id));
  });
}

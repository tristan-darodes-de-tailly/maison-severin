/**
 * Peuplement de la démonstration, ancré sur la date du jour : 60 jours
 * d'historique et 14 jours à venir. À date égale, le résultat est identique,
 * sauf les secrets (jetons de gestion, sel des mots de passe), tirés au hasard.
 */
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db";
import * as schema from "@/db/schema";
import {
  overlaps,
  presentIntervals,
  sumServices,
  type Interval,
  type SalonPlanning,
} from "@/domain/booking";
import { groupBy } from "@/lib/group-by";
import {
  addDays,
  addMinutes,
  DAY,
  dayBounds,
  daysBetween,
  fromLocal,
  localDateOf,
  MINUTE,
  weekdayOf,
  type LocalDate,
  type Weekday,
} from "@/lib/time";
import { hashPassword } from "../auth/password";
import { createManageToken, createReference } from "../booking/identifiers";
import { loadPlanning } from "../booking/planning";
import { manageUrl, REMINDER_LEAD } from "../mail/outbox";
import { renderEmail } from "../mail/templates";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "./accounts";
import {
  BOOKING_NOTES,
  CATEGORIES,
  CUSTOMER_NOTES,
  FIRST_NAMES,
  LAST_NAMES,
  OPENING_HOURS,
  SALON,
  TEAM,
  type Audience,
} from "./dataset";
import { Random } from "./random";

const SEED = 1789;
const HISTORY_DAYS = 60;
const UPCOMING_DAYS = 14;
/** De quoi espacer les visites comme dans la vraie vie : trois à dix semaines. */
const CUSTOMER_COUNT = 460;
/** Les courriels ne sont rédigés que pour la période récente. */
const EMAIL_HISTORY_DAYS = 7;

/**
 * Identifiant stable dérivé d'un nom : une remise à zéro ne casse ni les liens
 * ni les pages en cache qui citent une prestation ou un coiffeur.
 */
function stableId(name: string): string {
  const hash = createHash("sha256").update(`maison-severin:${name}`).digest("hex");
  const variant = ((parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `8${hash.slice(13, 16)}`,
    `${variant}${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join("-");
}

/** Jours fériés à date fixe où le salon ferme. */
const HOLIDAYS: Record<string, string> = {
  "01-01": "Jour de l’an",
  "05-01": "Fête du Travail",
  "05-08": "Victoire 1945",
  "07-14": "Fête nationale",
  "08-15": "Assomption",
  "11-01": "Toussaint",
  "11-11": "Armistice",
  "12-25": "Noël",
};

type NewAppointment = typeof schema.appointments.$inferInsert & { id: string };
type NewLine = typeof schema.appointmentLines.$inferInsert;

interface DemoCustomer {
  id: string;
  audience: Audience;
  /** Poids au tirage : les habitués reviennent plus souvent. */
  loyalty: number;
  /** Coiffeur attitré. */
  favourite: string;
  /** Première date possible ; `null` pour les clients déjà connus du salon. */
  joinedOn: LocalDate | null;
  visits: LocalDate[];
}

export interface SeedSummary {
  customers: number;
  appointments: number;
  upcoming: number;
  emails: number;
}

const weekdayRanges = (hours: Partial<Record<Weekday, [number, number][]>>) =>
  Object.entries(hours).flatMap(([weekday, ranges]) =>
    ranges.map(([startMinute, endMinute]) => ({
      weekday: Number(weekday),
      startMinute,
      endMinute,
    })),
  );

async function clear(transaction: Transaction): Promise<void> {
  await transaction.execute(sql`
    truncate ${schema.emails}, ${schema.appointmentLines}, ${schema.appointments},
      ${schema.customers}, ${schema.stylistServices}, ${schema.services},
      ${schema.serviceCategories}, ${schema.timeOff}, ${schema.workingHours},
      ${schema.stylists}, ${schema.openingHours}, ${schema.salonSettings},
      ${schema.rateLimits}, ${schema.sessions}, ${schema.users}
  `);
}

async function insertSalon(transaction: Transaction) {
  const [settings] = await transaction.insert(schema.salonSettings).values(SALON).returning();
  await transaction.insert(schema.openingHours).values(weekdayRanges(OPENING_HOURS));

  const categories = await transaction
    .insert(schema.serviceCategories)
    .values(CATEGORIES.map(({ slug, name, description }, position) => ({
        id: stableId(`categorie:${slug}`),
        slug,
        name,
        description,
        position,
      })))
    .returning();
  const services = await transaction
    .insert(schema.services)
    .values(
      CATEGORIES.flatMap((category, index) =>
        category.services.map((service, position) => ({
          id: stableId(`prestation:${service.slug}`),
          categoryId: categories[index].id,
          slug: service.slug,
          name: service.name,
          description: service.description,
          durationMinutes: service.duration,
          bufferMinutes: service.buffer,
          priceCents: service.price,
          position,
        })),
      ),
    )
    .returning();

  const users = await transaction
    .insert(schema.users)
    .values(
      await Promise.all(
        TEAM.map(async (member) => ({
          email: member.email,
          passwordHash: await hashPassword(DEMO_PASSWORD),
          role: member.email === DEMO_ACCOUNTS.owner ? ("owner" as const) : ("staff" as const),
        })),
      ),
    )
    .returning();
  const stylists = await transaction
    .insert(schema.stylists)
    .values(
      TEAM.map((member, position) => ({
        id: stableId(`coiffeur:${member.slug}`),
        userId: users[position].id,
        slug: member.slug,
        firstName: member.firstName,
        lastName: member.lastName,
        title: member.title,
        bio: member.bio,
        pattern: member.pattern,
        position,
      })),
    )
    .returning();

  const serviceBySlug = new Map(services.map((service) => [service.slug, service]));
  await transaction.insert(schema.workingHours).values(
    TEAM.flatMap((member, index) =>
      weekdayRanges(member.hours).map((range) => ({ ...range, stylistId: stylists[index].id })),
    ),
  );
  await transaction.insert(schema.stylistServices).values(
    TEAM.flatMap((member, index) =>
      member.services.map((slug) => ({
        stylistId: stylists[index].id,
        serviceId: serviceBySlug.get(slug)!.id,
      })),
    ),
  );
  return { settings, stylists, serviceBySlug };
}

async function insertTimeOff(
  transaction: Transaction,
  stylists: schema.Stylist[],
  today: LocalDate,
): Promise<void> {
  const idOf = (slug: string) => stylists.find((stylist) => stylist.slug === slug)!.id;
  const days = (from: number, to: number) => ({
    startsAt: dayBounds(addDays(today, from)).start,
    endsAt: dayBounds(addDays(today, to)).end,
  });

  const holidays = Array.from({ length: HISTORY_DAYS + 121 }, (_, index) =>
    addDays(today, index - HISTORY_DAYS),
  )
    .filter((date) => date.slice(5) in HOLIDAYS)
    .map((date) => ({
      kind: "closure" as const,
      startsAt: dayBounds(date).start,
      endsAt: dayBounds(date).end,
      reason: HOLIDAYS[date.slice(5)],
    }));

  await transaction.insert(schema.timeOff).values([
    { stylistId: idOf("nina"), kind: "vacation", ...days(-38, -32), reason: "Congés" },
    { stylistId: idOf("lila"), kind: "vacation", ...days(11, 17), reason: "Congés" },
    { stylistId: idOf("severin"), kind: "absence", ...days(-20, -20), reason: "Salon professionnel" },
    {
      stylistId: idOf("malo"),
      kind: "absence",
      startsAt: fromLocal(addDays(today, 5), 15 * 60),
      endsAt: fromLocal(addDays(today, 5), 17 * 60),
      reason: "Formation",
    },
  ]);
  if (holidays.length > 0) await transaction.insert(schema.timeOff).values(holidays);
}

function createCustomers(random: Random, stylists: schema.Stylist[], today: LocalDate, now: Date) {
  const usedNames = new Set<string>();
  const slugify = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]+/g, "-");

  return Array.from({ length: CUSTOMER_COUNT }, (_, index) => {
    const isDemoClient = index === 0;
    const audience: Audience = isDemoClient
      ? "women"
      : random.weighted(["women", "men", "children"] as const, (kind) =>
          kind === "women" ? 11 : kind === "men" ? 10 : 2,
        );
    let firstName = "Camille";
    let lastName = "Vasseur";
    while (!isDemoClient) {
      firstName = random.pick(FIRST_NAMES[audience]);
      lastName = random.pick(LAST_NAMES);
      if (!usedNames.has(`${firstName} ${lastName}`)) break;
    }
    usedNames.add(`${firstName} ${lastName}`);

    const candidates = TEAM.filter((member) =>
      member.visits.some((visit) => visit.audience === audience),
    );
    const favourite = random.weighted(candidates, (member) =>
      member.visits.reduce(
        (sum, visit) => sum + (visit.audience === audience ? visit.weight : 0),
        0,
      ),
    );
    const isNew = !isDemoClient && random.chance(0.17);
    const joinedOn = isNew
      ? addDays(today, random.integer(-HISTORY_DAYS + 5, UPCOMING_DAYS - 4))
      : null;
    const hasEmail = isDemoClient || random.chance(0.93);

    const row = {
      id: stableId(`client:${index}`),
      firstName,
      lastName,
      email: hasEmail ? `${slugify(firstName)}.${slugify(lastName)}@courriel.example` : null,
      // 06 39 98 : tranche de mobiles réservée aux œuvres de fiction.
      phone: `063998${String((index * 7919 + SEED) % 10_000).padStart(4, "0")}`,
      notes: random.chance(0.28) ? random.pick(CUSTOMER_NOTES[audience]) : "",
      // Recalculé plus loin pour les nouveaux clients.
      createdAt: new Date(now.getTime() - random.integer(80, 900) * DAY),
    };
    const profile: DemoCustomer = {
      id: row.id,
      audience,
      loyalty: random.pick([1, 1, 2, 3, 5]),
      favourite: stylists.find((stylist) => stylist.slug === favourite.slug)!.slug,
      joinedOn,
      visits: [],
    };
    return { row, profile };
  });
}

/** Choisit un client plausible : bon profil, déjà inscrit, pas venu récemment. */
function chooseCustomer(
  random: Random,
  customers: DemoCustomer[],
  audience: Audience,
  stylistSlug: string,
  date: LocalDate,
): DemoCustomer {
  const eligible = customers.filter(
    (customer) =>
      customer.audience === audience && (customer.joinedOn === null || customer.joinedOn <= date),
  );
  const sinceLastVisit = (customer: DemoCustomer) =>
    Math.min(...customer.visits.map((visit) => Math.abs(daysBetween(visit, date))), Infinity);
  // Quatre semaines entre deux visites ; moins quand personne d'autre n'est libre.
  for (const minimumGap of [28, 21, 14, 7, 1]) {
    const rested = eligible.filter((customer) => sinceLastVisit(customer) >= minimumGap);
    if (rested.length > 0) {
      return random.weighted(
        rested,
        (customer) =>
          customer.loyalty *
          (customer.favourite === stylistSlug ? 6 : 1) *
          // Un nouveau client vient d'abord peu après son arrivée.
          (customer.joinedOn && customer.visits.length === 0 ? 8 : 1),
      );
    }
  }
  return random.pick(eligible);
}

/** Part du temps à remplir, selon le jour et l'éloignement. */
function demandOn(date: LocalDate, today: LocalDate): number {
  const distance = daysBetween(today, date);
  const saturday = weekdayOf(date) === 6 ? 0.14 : 0;
  if (distance <= 0) return 0.5 + 0.1 * (1 + distance / HISTORY_DAYS) + saturday;
  return 0.68 - 0.22 * (distance / UPCOMING_DAYS) + saturday;
}

function createAppointments(
  random: Random,
  context: {
    planning: SalonPlanning;
    stylists: schema.Stylist[];
    serviceBySlug: Map<string, schema.Service>;
    customers: DemoCustomer[];
    today: LocalDate;
    now: Date;
  },
) {
  const { planning, stylists, serviceBySlug, customers, today, now } = context;
  const step = planning.rules.slotStepMinutes * MINUTE;
  const created: { appointment: NewAppointment; lines: NewLine[] }[] = [];

  for (let offset = -HISTORY_DAYS; offset <= UPCOMING_DAYS; offset++) {
    const date = addDays(today, offset);
    const demand = demandOn(date, today);

    for (const member of TEAM) {
      const stylist = stylists.find((candidate) => candidate.slug === member.slug)!;
      const stylistPlanning = planning.stylists.find(({ id }) => id === stylist.id)!;

      for (const present of presentIntervals(planning, stylistPlanning, date)) {
        let cursor = Math.ceil(present.start / step) * step;
        while (cursor < present.end) {
          const fitting = member.visits.filter((visit) => {
            const selected = visit.services.map((slug) => serviceBySlug.get(slug)!);
            return cursor + sumServices(selected).blockedMinutes * MINUTE <= present.end;
          });
          if (fitting.length === 0) break;
          if (!random.chance(demand)) {
            cursor += random.pick([1, 2, 2, 3]) * step;
            continue;
          }

          const visit = random.weighted(fitting, ({ weight }) => weight);
          const selected = visit.services.map((slug) => serviceBySlug.get(slug)!);
          const totals = sumServices(selected);
          const customer = chooseCustomer(random, customers, visit.audience, member.slug, date);
          const startsAt = new Date(cursor);

          const origin = random.weighted(["online", "phone", "walk_in"] as const, (kind) =>
            kind === "online" ? 68 : kind === "phone" ? 27 : startsAt <= now ? 5 : 0,
          );
          const leadDays = origin === "walk_in" ? 0 : random.integer(1, 16);
          // Une réservation à venir est forcément antérieure à maintenant.
          const latest = Math.min(startsAt.getTime(), now.getTime());
          const createdAt = new Date(
            origin === "walk_in"
              ? latest - 5 * MINUTE
              : latest - leadDays * DAY + random.integer(0, 14 * 60) * MINUTE - 14 * 60 * MINUTE,
          );

          const isOver = startsAt.getTime() + totals.durationMinutes * MINUTE <= now.getTime();
          // Les rappels portent leurs fruits : moins d'absences avec le temps.
          const noShowRate = 0.035 + 0.055 * Math.min(1, Math.max(0, -offset / HISTORY_DAYS));
          const draw = random.next();
          const status: schema.AppointmentStatus =
            draw < 0.06 && origin !== "walk_in"
              ? "cancelled"
              : !isOver
                ? "confirmed"
                : draw < 0.06 + noShowRate && origin !== "walk_in"
                  ? "no_show"
                  : "completed";
          const cancelledAt =
            status === "cancelled"
              ? new Date(createdAt.getTime() + (latest - createdAt.getTime()) * random.next())
              : null;

          const appointmentId = stableId(`rendez-vous:${created.length}`);
          created.push({
            appointment: {
              id: appointmentId,
              reference: createReference((max) => random.integer(0, max - 1)),
              manageToken: createManageToken(),
              customerId: customer.id,
              stylistId: stylist.id,
              startsAt,
              endsAt: addMinutes(startsAt, totals.durationMinutes),
              blockedUntil: addMinutes(startsAt, totals.blockedMinutes),
              status,
              origin,
              anyStylist: origin === "online" && random.chance(0.3),
              totalPriceCents: totals.priceCents,
              customerNote: origin === "online" && random.chance(0.1) ? random.pick(BOOKING_NOTES) : "",
              cancelledAt,
              cancelledBy: cancelledAt ? (random.chance(0.85) ? "client" : "salon") : null,
              createdAt,
              updatedAt: cancelledAt ?? createdAt,
            },
            lines: selected.map((service, position) => ({
              appointmentId,
              serviceId: service.id,
              position,
              name: service.name,
              durationMinutes: service.durationMinutes,
              bufferMinutes: service.bufferMinutes,
              priceCents: service.priceCents,
            })),
          });

          if (status !== "cancelled") customer.visits.push(date);
          // Un créneau annulé est souvent repris : le curseur reste sur place.
          if (status === "cancelled" && random.chance(0.6)) continue;
          cursor = Math.ceil((cursor + totals.blockedMinutes * MINUTE) / step) * step;
        }
      }
    }
  }
  return created;
}

type Created = ReturnType<typeof createAppointments>;

/**
 * Le compte client de démonstration a toujours quelque chose à montrer : trois
 * visites passées et un rendez-vous à venir, repris à des clients de passage.
 */
function giveHistoryToDemoClient(created: Created, demoClient: DemoCustomer, now: Date): void {
  const own = created.filter(({ appointment }) => appointment.customerId === demoClient.id);
  const suitable = created.filter(
    ({ appointment, lines }) =>
      appointment.status !== "cancelled" &&
      appointment.status !== "no_show" &&
      appointment.origin === "online" &&
      lines.some((line) => line.name.startsWith("Coupe cheveux")) &&
      !own.some((mine) => mine.appointment.id === appointment.id),
  );
  const isUpcoming = ({ appointment }: Created[number]) =>
    appointment.startsAt.getTime() > now.getTime() + 2 * DAY;
  const isFarFromOwn = ({ appointment }: Created[number]) =>
    own.every(
      (mine) =>
        Math.abs(mine.appointment.startsAt.getTime() - appointment.startsAt.getTime()) >= 12 * DAY,
    );

  if (!own.some((item) => isUpcoming(item) && item.appointment.status === "confirmed")) {
    const next = suitable.find((item) => isUpcoming(item));
    if (next) {
      next.appointment.customerId = demoClient.id;
      own.push(next);
    }
  }
  for (const candidate of suitable) {
    if (own.filter(({ appointment }) => appointment.status === "completed").length >= 3) break;
    if (candidate.appointment.status === "completed" && isFarFromOwn(candidate)) {
      candidate.appointment.customerId = demoClient.id;
      own.push(candidate);
    }
  }
}

function createEmails(
  created: Created,
  context: {
    settings: schema.SalonSettings;
    stylists: schema.Stylist[];
    customers: ReturnType<typeof createCustomers>;
    now: Date;
  },
): (typeof schema.emails.$inferInsert)[] {
  const { settings, stylists, customers, now } = context;
  const since = now.getTime() - EMAIL_HISTORY_DAYS * DAY;

  return created.flatMap(({ appointment, lines }) => {
    const customer = customers.find(({ row }) => row.id === appointment.customerId)!.row;
    const isRecent = appointment.startsAt.getTime() >= since;
    if (!customer.email || !isRecent || appointment.origin === "walk_in") return [];

    const message = (kind: schema.EmailKind, scheduledFor: Date, discarded = false) => ({
      appointmentId: appointment.id,
      kind,
      status: discarded ? ("discarded" as const) : ("queued" as const),
      recipientName: `${customer.firstName} ${customer.lastName}`,
      recipientEmail: customer.email!,
      scheduledFor,
      createdAt: kind === "reminder" ? appointment.createdAt : scheduledFor,
      ...renderEmail(kind, {
        salon: settings,
        customer,
        stylistName: stylists.find(({ id }) => id === appointment.stylistId)!.firstName,
        startsAt: appointment.startsAt,
        durationMinutes: (appointment.endsAt.getTime() - appointment.startsAt.getTime()) / MINUTE,
        totalPriceCents: appointment.totalPriceCents,
        serviceNames: lines.map((line) => line.name),
        reference: appointment.reference,
        manageUrl: manageUrl(appointment.manageToken),
        cancellationLimitMinutes: settings.cancellationLimitMinutes,
      }),
    });

    const messages = [message("confirmation", appointment.createdAt!)];
    const reminderAt = new Date(appointment.startsAt.getTime() - REMINDER_LEAD);
    const { cancelledAt } = appointment;
    if (reminderAt > appointment.createdAt!) {
      messages.push(message("reminder", reminderAt, !!cancelledAt && cancelledAt < reminderAt));
    }
    if (cancelledAt) messages.push(message("cancellation", cancelledAt));
    return messages;
  });
}

/** Contrôle final, avant même que la base n'applique sa propre contrainte. */
function assertNoOverlap(created: Created): void {
  const byStylist = groupBy(
    created.filter(({ appointment }) => appointment.status !== "cancelled"),
    ({ appointment }) => appointment.stylistId,
  );
  for (const items of byStylist.values()) {
    const intervals: Interval[] = items
      .map(({ appointment }) => ({
        start: appointment.startsAt.getTime(),
        end: appointment.blockedUntil.getTime(),
      }))
      .sort((a, b) => a.start - b.start);
    intervals.forEach((interval, index) => {
      const next = intervals[index + 1];
      if (next && overlaps(interval, next)) {
        throw new Error(`Chevauchement le ${new Date(next.start).toISOString()}`);
      }
    });
  }
}

async function insertInBatches<Row>(rows: Row[], insert: (batch: Row[]) => Promise<unknown>) {
  const size = 500;
  for (let index = 0; index < rows.length; index += size) {
    await insert(rows.slice(index, index + size));
  }
}

/** Efface toutes les données, puis recrée la démonstration en une transaction. */
export async function seedDemo(database: Database, now = new Date()): Promise<SeedSummary> {
  const random = new Random(SEED);
  const today = localDateOf(now);

  return database.transaction(async (transaction) => {
    await clear(transaction);
    const { settings, stylists, serviceBySlug } = await insertSalon(transaction);
    await insertTimeOff(transaction, stylists, today);

    const planning = await loadPlanning(transaction, settings, {
      from: addDays(today, -HISTORY_DAYS),
      to: addDays(today, UPCOMING_DAYS),
    });
    const customers = createCustomers(random, stylists, today, now);
    const demoClient = customers[0];
    const created = createAppointments(random, {
      planning,
      stylists,
      serviceBySlug,
      customers: customers.map(({ profile }) => profile),
      today,
      now,
    });
    giveHistoryToDemoClient(created, demoClient.profile, now);
    assertNoOverlap(created);

    // La fiche d'un nouveau client date de sa première réservation.
    for (const { row, profile } of customers) {
      const bookedAt = created
        .filter(({ appointment }) => appointment.customerId === row.id)
        .map(({ appointment }) => appointment.createdAt!.getTime());
      if (profile.joinedOn && bookedAt.length > 0) row.createdAt = new Date(Math.min(...bookedAt));
    }

    const [clientUser] = await transaction
      .insert(schema.users)
      .values({ email: DEMO_ACCOUNTS.client, passwordHash: await hashPassword(DEMO_PASSWORD) })
      .returning();
    await transaction.insert(schema.customers).values(
      customers.map(({ row }) => ({
        ...row,
        userId: row.id === demoClient.row.id ? clientUser.id : null,
      })),
    );
    await insertInBatches(created, (batch) =>
      transaction.insert(schema.appointments).values(batch.map(({ appointment }) => appointment)),
    );
    await insertInBatches(
      created.flatMap(({ lines }) => lines),
      (batch) => transaction.insert(schema.appointmentLines).values(batch),
    );
    const messages = createEmails(created, { settings, stylists, customers, now });
    await insertInBatches(messages, (batch) => transaction.insert(schema.emails).values(batch));

    return {
      customers: customers.length,
      appointments: created.length,
      upcoming: created.filter(
        ({ appointment }) => appointment.startsAt > now && appointment.status === "confirmed",
      ).length,
      emails: messages.length,
    };
  });
}

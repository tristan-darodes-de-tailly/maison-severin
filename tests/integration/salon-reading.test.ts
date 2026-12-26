import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { addDays, localDateOf } from "@/lib/time";
import { cancelAppointment, createAppointment, setAttendance } from "@/server/booking/service";
import { getAgenda, getLandingDay, getUnchecked, getUpcoming } from "@/server/salon/agenda";
import {
  getCustomerSheet,
  listCustomers,
  saveCustomerDetails,
  saveCustomerNotes,
  suggestCustomers,
  visitInterval,
} from "@/server/salon/customers";
import { getPeriodReport, getWeeklyActivity } from "@/server/salon/stats";
import { addTimeOff } from "@/server/salon/team";
import { at } from "../support/planning";
import { createSalon, openTestDatabase, type TestSalon } from "../support/salon";

const database = openTestDatabase();
const NOW = at("2027-01-16", "20");

let salon: TestSalon;
beforeEach(async () => {
  salon = await createSalon(database);
});
afterAll(() => database.close());

interface Visit {
  date: string;
  time?: string;
  outcome?: "completed" | "no_show" | "cancelled" | "confirmed";
  serviceIds?: string[];
  firstName?: string;
  customerId?: string;
}

/** Rendez-vous pris la veille, puis pointé à son heure de fin. */
async function visit({ date, time = "10", outcome = "completed", serviceIds, firstName = "Hélène", customerId }: Visit) {
  const now = at(addDays(date, -1), "8");
  const appointment = await createAppointment(
    database,
    {
      serviceIds: serviceIds ?? [salon.cut.id],
      stylistId: salon.ines.id,
      startsAt: at(date, time),
      origin: "phone",
      customer: customerId
        ? { kind: "existing", customerId }
        : {
            kind: "guest",
            details: { firstName, lastName: "D’Arc", email: `${firstName.length}@courriel.example`, phone: "0612345678" },
          },
    },
    { now },
  );
  if (outcome === "cancelled") {
    await cancelAppointment(database, { appointmentId: appointment.id, channel: "salon" }, { now });
  } else if (outcome !== "confirmed") {
    await setAttendance(database, { appointmentId: appointment.id, status: outcome }, { now: appointment.endsAt });
  }
  return appointment;
}

describe("chiffres", () => {
  it("compte le mois en cours et le compare aux mêmes jours", async () => {
    const first = await visit({ date: "2026-12-01" });
    const { customerId } = first;
    await visit({ date: "2026-12-29", customerId }); // hors des seize premiers jours
    await visit({ date: "2027-01-05", customerId });
    await visit({ date: "2027-01-06", customerId, serviceIds: [salon.color.id] });
    await visit({ date: "2027-01-07", customerId, outcome: "no_show" });
    await visit({ date: "2027-01-08", customerId, outcome: "cancelled" });
    await visit({ date: "2027-01-19", customerId, outcome: "confirmed" });

    const report = await getPeriodReport(database, "mois", NOW);
    expect(report.figures).toMatchObject({
      revenueCents: 3200 + 7200,
      completed: 2,
      noShows: 1,
      noShowRate: 1 / 3,
    });
    expect(report.previous).toMatchObject({ revenueCents: 3200, completed: 1 });
    expect(report.ahead).toEqual({ count: 1, revenueCents: 3200 });
    expect(report.categories).toMatchObject([{ name: "Salon", revenueCents: 10_400, count: 2 }]);
    expect(report.services.map(({ name }) => name)).toEqual(["Couleur", "Coupe"]);

    // Douze jours ouverts du 1er au 16 janvier, huit heures par jour et par coiffeur ;
    // réservé : 50 + 100 + 50 minutes, annulation exclue.
    expect(report.figures.occupancyRate).toBeCloseTo(200 / (12 * 2 * 480), 6);
  });

  it("déduit congés et fermetures du temps de présence", async () => {
    await visit({ date: "2027-01-05" });
    const closed = { stylistId: null, kind: "closure" as const, reason: null };
    await addTimeOff(database, { ...closed, startsAt: at("2027-01-06", "0"), endsAt: at("2027-01-17", "0") }, { now: NOW });
    const report = await getPeriodReport(database, "mois", NOW);
    // Restent les 1er, 2 et 5 janvier.
    expect(report.figures.occupancyRate).toBeCloseTo(50 / (3 * 2 * 480), 6);
  });

  it("ne compare pas à une période que l'historique ne couvre pas", async () => {
    await visit({ date: "2026-12-15" });
    expect((await getPeriodReport(database, "mois", NOW)).previous).toBeNull();
  });

  it("reste lisible sans aucun rendez-vous", async () => {
    const report = await getPeriodReport(database, "30-jours", NOW);
    expect(report.figures).toMatchObject({ revenueCents: 0, noShowRate: null, occupancyRate: 0 });
    expect(report.categories).toEqual([]);
  });

  it("range l'activité par semaine, du lundi au dimanche", async () => {
    await visit({ date: "2027-01-12" });
    await visit({ date: "2027-01-16", outcome: "no_show" });
    await visit({ date: "2027-01-13", outcome: "cancelled" });
    await visit({ date: "2027-01-19", outcome: "confirmed" });
    const weeks = await getWeeklyActivity(database, NOW);
    expect(weeks).toHaveLength(11);
    expect(weeks.find(({ isCurrent }) => isCurrent)).toEqual({
      monday: "2027-01-11",
      isCurrent: true,
      past: 2,
      upcoming: 0,
      revenueCents: 3200,
    });
    expect(weeks.find(({ monday }) => monday === "2027-01-18")).toMatchObject({ past: 0, upcoming: 1 });
  });
});

describe("agenda", () => {
  it("donne la journée, présence et rendez-vous séparés", async () => {
    const appointment = await visit({ date: "2027-01-12" });
    const data = await getAgenda(database, { from: "2027-01-12", to: "2027-01-12" }, NOW);
    expect(data.appointments).toMatchObject([{ id: appointment.id, stylistId: salon.ines.id }]);
    expect(data.planning.stylists.every(({ appointments }) => appointments.length === 0)).toBe(true);
    // La forme doit survivre à la route JSON.
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });

  it("s'ouvre sur le prochain jour ouvert", async () => {
    expect(await getLandingDay(database, at("2027-01-16", "10"))).toBe("2027-01-16");
    expect(await getLandingDay(database, at("2027-01-17", "10"))).toBe("2027-01-19");
  });

  it("compte ce qui reste à pointer et ce qui vient", async () => {
    await visit({ date: "2027-01-12", outcome: "confirmed" });
    const next = await visit({ date: "2027-01-19", outcome: "confirmed" });
    expect(await getUnchecked(database, undefined, NOW)).toEqual({ count: 1, oldestDay: "2027-01-12" });
    expect(await getUnchecked(database, salon.malo.id, NOW)).toEqual({ count: 0, oldestDay: null });
    expect(await getUpcoming(database, { limit: 5 }, NOW)).toMatchObject([{ id: next.id }]);
  });
});

describe("clients", () => {
  it("cherche sans accents, par morceaux de nom, téléphone ou courriel", async () => {
    await visit({ date: "2027-01-12" });
    await visit({ date: "2027-01-13", firstName: "Paul" });
    const names = async (search: string) =>
      (await suggestCustomers(database, search)).map(({ firstName }) => firstName);
    expect(await names("helene")).toEqual(["Hélène"]);
    expect(await names("arc hél")).toEqual(["Hélène"]);
    expect(await names("06 12 34")).toEqual(["Hélène", "Paul"]);
    expect(await names("+33 6 12")).toEqual(["Hélène", "Paul"]);
    expect(await names("%")).toEqual([]);
    expect(await names("100%")).toEqual([]);
  });

  it("trie, compte et ramène une page inconnue à la dernière", async () => {
    const { customerId } = await visit({ date: "2027-01-12" });
    await visit({ date: "2027-01-13", customerId });
    await visit({ date: "2027-01-14", firstName: "Paul", serviceIds: [salon.color.id] });
    const list = (sort: "visites" | "depense" | "derniere-visite", page = 1) =>
      listCustomers(database, { search: "", sort, page }, NOW);
    expect((await list("visites")).rows[0]).toMatchObject({ firstName: "Hélène", visits: 2, spentCents: 6400 });
    expect((await list("depense")).rows[0]).toMatchObject({ firstName: "Paul", spentCents: 7200 });
    expect((await list("derniere-visite")).rows[0].firstName).toBe("Paul");
    expect(await list("visites", 99)).toMatchObject({ page: 1, pageCount: 1, total: 2 });
  });

  it("résume une fiche", async () => {
    const { customerId } = await visit({ date: "2027-01-02" });
    await visit({ date: "2027-01-12", customerId });
    await visit({ date: "2027-01-13", customerId, outcome: "no_show" });
    await visit({ date: "2027-01-19", customerId, outcome: "confirmed" });
    const sheet = await getCustomerSheet(database, customerId, NOW);
    expect(sheet).toMatchObject({ visits: 2, noShows: 1, spentCents: 6400, intervalDays: 10, favouriteStylist: "Inès" });
    expect(sheet!.upcoming).toHaveLength(1);
    expect(sheet!.history).toHaveLength(3);
    expect(localDateOf(sheet!.history[0].startsAt)).toBe("2027-01-13");
    expect(visitInterval([NOW])).toBeNull();
  });

  it("modifie notes et coordonnées, sauf le courriel d'un compte", async () => {
    const { customerId: id } = await visit({ date: "2027-01-12" });
    await saveCustomerNotes(database, { id, notes: "Eau tiède." });
    const details = { firstName: "Hélène", lastName: "Arc", phone: null, email: "nouveau@courriel.example" };
    await saveCustomerDetails(database, { id, ...details });
    const read = async () =>
      (await database.select().from(schema.customers).where(eq(schema.customers.id, id)))[0];
    expect(await read()).toMatchObject({ ...details, notes: "Eau tiède." });

    const [account] = await database
      .insert(schema.users)
      .values({ email: "nouveau@courriel.example", passwordHash: "x" })
      .returning();
    await database.update(schema.customers).set({ userId: account.id }).where(eq(schema.customers.id, id));
    await expect(
      saveCustomerDetails(database, { id, ...details, email: "autre@courriel.example" }),
    ).rejects.toMatchObject({ name: "SalonError", field: "email" });
    await saveCustomerDetails(database, { id, ...details, phone: "0612345679" });
    expect(await read()).toMatchObject({ phone: "0612345679", email: "nouveau@courriel.example" });
  });
});

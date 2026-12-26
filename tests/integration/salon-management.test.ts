import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import type { WeeklyRange } from "@/domain/booking";
import { DAY } from "@/lib/time";
import { authenticate } from "@/server/auth/accounts";
import { createSession, findSessionUser } from "@/server/auth/sessions";
import { createAppointment, lockTeam } from "@/server/booking/service";
import {
  deleteCategory,
  deleteService,
  getFullCatalogue,
  moveService,
  saveCategory,
  saveService,
  setServiceActive,
  type ServiceInput,
} from "@/server/salon/catalogue";
import { ImpactError } from "@/server/salon/errors";
import { findDisplaced } from "@/server/salon/impact";
import { saveOpeningHours } from "@/server/salon/settings";
import {
  addStylist,
  addTimeOff,
  removeTimeOff,
  renewStaffPassword,
  saveSkills,
  saveWorkingHours,
  setStylistActive,
  type NewTimeOff,
} from "@/server/salon/team";
import { at, clock } from "../support/planning";
import { createSalon, openTestDatabase, type TestSalon } from "../support/salon";

const database = openTestDatabase();
const TUESDAY = "2027-01-12";
const NOW = at("2027-01-09", "10");
const options = { now: NOW };

let salon: TestSalon;
beforeEach(async () => {
  salon = await createSalon(database);
});
afterAll(() => database.close());

const book = (time = "10", stylist = salon.ines, serviceIds = [salon.cut.id]) =>
  createAppointment(
    database,
    {
      serviceIds,
      stylistId: stylist.id,
      startsAt: at(TUESDAY, time),
      customer: {
        kind: "guest",
        details: { firstName: "Jeanne", lastName: "Fabre", email: null, phone: "0612345678" },
      },
      origin: "phone",
    },
    options,
  );

const afternoons: WeeklyRange[] = [{ weekday: 2, startMinute: clock("13"), endMinute: clock("18") }];

const vacation = (overrides: Partial<NewTimeOff> = {}): NewTimeOff => ({
  stylistId: salon.ines.id,
  kind: "vacation",
  startsAt: at(TUESDAY, "0"),
  endsAt: at("2027-01-13", "0"),
  reason: null,
  ...overrides,
});

const impactOf = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(ImpactError);
  return (error as ImpactError).appointments;
};

const hoursOf = (stylistId: string) =>
  database.select().from(schema.workingHours).where(eq(schema.workingHours.stylistId, stylistId));

describe("modification qui touche des rendez-vous", () => {
  it("les liste et n'écrit rien tant qu'ils ne sont pas acceptés", async () => {
    const appointment = await book();
    const before = await hoursOf(salon.ines.id);
    const change = { stylistId: salon.ines.id, ranges: afternoons };
    const displaced = await impactOf(saveWorkingHours(database, change, options));
    expect(displaced).toMatchObject([
      { id: appointment.id, customerName: "Jeanne Fabre", services: "Coupe", reason: "outside_hours" },
    ]);
    expect(await hoursOf(salon.ines.id)).toEqual(before);

    await saveWorkingHours(database, change, { ...options, acceptedIds: [appointment.id] });
    expect(await hoursOf(salon.ines.id)).toMatchObject(afternoons);
    // Le rendez-vous est intact, et signalé.
    const [kept] = await database.select().from(schema.appointments);
    expect(kept).toMatchObject({ status: "confirmed", startsAt: at(TUESDAY, "10") });
    expect(await findDisplaced(database, NOW)).toHaveLength(1);
  });

  it("redemande confirmation si un autre rendez-vous est apparu entre-temps", async () => {
    const seen = await book("10");
    const unseen = await book("11");
    const displaced = await impactOf(
      addTimeOff(database, vacation(), { ...options, acceptedIds: [seen.id] }),
    );
    expect(displaced.map(({ id }) => id)).toEqual([seen.id, unseen.id]);
    expect(await database.select().from(schema.timeOff)).toEqual([]);
  });

  it("ne reparle pas d'un rendez-vous déjà en défaut", async () => {
    const appointment = await book();
    await addTimeOff(database, vacation(), { ...options, acceptedIds: [appointment.id] });
    await saveOpeningHours(database, afternoons, options);
    expect(await findDisplaced(database, NOW)).toHaveLength(1);
  });

  it("ignore le passé et les annulés", async () => {
    await book();
    await saveWorkingHours(
      database,
      { stylistId: salon.ines.id, ranges: [] },
      { now: at("2027-01-13", "8") },
    );
    expect(await hoursOf(salon.ines.id)).toEqual([]);
  });

  it("vaut pour chaque façon de toucher à la présence", async () => {
    await book();
    const { ines, cut } = salon;
    const reasons = [
      [() => saveOpeningHours(database, afternoons, options), "outside_hours"],
      [() => addTimeOff(database, vacation(), options), "stylist_absent"],
      [() => addTimeOff(database, vacation({ stylistId: null, kind: "closure" }), options), "salon_closed"],
      [() => saveSkills(database, { stylistId: ines.id, serviceIds: [] }, options), "not_qualified"],
      [() => setStylistActive(database, { stylistId: ines.id, active: false }, options), "unknown_stylist"],
      [() => saveService(database, { ...serviceInput(), id: cut.id, stylistIds: [salon.malo.id] }, options), "not_qualified"],
    ] as const;
    for (const [work, reason] of reasons) {
      expect(await impactOf(work())).toMatchObject([{ reason }]);
    }
  });
});

describe("équipe", () => {
  it("rend la plage réservable en retirant une absence", async () => {
    const absence = await addTimeOff(database, vacation(), options);
    await expect(book()).rejects.toMatchObject({ code: "stylist_absent" });
    await removeTimeOff(database, absence.id);
    await expect(book()).resolves.toMatchObject({ status: "confirmed" });
    await expect(removeTimeOff(database, absence.id)).rejects.toMatchObject({ name: "SalonError" });
  });

  it("garde au moins un coiffeur actif", async () => {
    await setStylistActive(database, { stylistId: salon.ines.id, active: false }, options);
    await expect(
      setStylistActive(database, { stylistId: salon.malo.id, active: false }, options),
    ).rejects.toThrow("au moins un coiffeur");
    const team = await database.select().from(schema.stylists);
    expect(team.filter(({ active }) => active)).toHaveLength(1);
  });

  it("refuse une prestation disparue et un coiffeur inconnu", async () => {
    const unknown = "00000000-0000-4000-8000-000000000000";
    await expect(
      saveSkills(database, { stylistId: salon.ines.id, serviceIds: [unknown] }, options),
    ).rejects.toMatchObject({ name: "SalonError" });
    await expect(
      saveWorkingHours(database, { stylistId: unknown, ranges: [] }, options),
    ).rejects.toMatchObject({ name: "SalonError" });
  });
});

describe("accès des coiffeurs", () => {
  const newcomer = { firstName: "Inès", lastName: "Royer", title: "Barbière", email: "ines.royer@courriel.example" };
  const login = (credentials: { email: string; password: string }) =>
    authenticate(database, { ...credentials, address: "203.0.113.7" }, NOW);

  it("ajoute un coiffeur qui se connecte, sans être encore réservable", async () => {
    const { stylistId, credentials } = await addStylist(database, newcomer);
    expect(credentials.password).toMatch(/^[2-9a-hjkmnp-z]{4}(-[2-9a-hjkmnp-z]{4}){2}$/);
    expect(await login(credentials)).toMatchObject({ ok: true, role: "staff" });
    const created = (await database.select().from(schema.stylists)).find(({ id }) => id === stylistId);
    expect(created).toMatchObject({ slug: "ines-2", position: 3, active: true });
    await expect(book("10", created)).rejects.toMatchObject({ code: "not_qualified" });
  });

  it("refuse une adresse déjà utilisée sans laisser de coiffeur sans compte", async () => {
    await addStylist(database, newcomer);
    await expect(addStylist(database, newcomer)).rejects.toMatchObject({ name: "SalonError", field: "email" });
    expect(await database.select().from(schema.stylists)).toHaveLength(3);
  });

  it("coupe l'accès d'un coiffeur désactivé : session ouverte et connexion", async () => {
    const { stylistId, credentials } = await addStylist(database, newcomer);
    const account = await login(credentials);
    if (!account.ok) throw new Error("connexion refusée");
    const { token } = await createSession(database, account.userId, NOW);

    await setStylistActive(database, { stylistId, active: false }, options);
    expect(await findSessionUser(database, token, NOW)).toBeNull();
    expect(await database.select().from(schema.sessions)).toEqual([]);
    expect(await login(credentials)).toEqual({ ok: false, reason: "access_cut" });
    expect(await login({ ...credentials, password: "au hasard" })).toEqual({ ok: false, reason: "invalid_credentials" });

    await setStylistActive(database, { stylistId, active: true }, options);
    expect(await login(credentials)).toMatchObject({ ok: true });
    // La session d'avant ne revient pas avec l'accès.
    expect(await findSessionUser(database, token, NOW)).toBeNull();
  });

  it("n'enferme jamais le gérant dehors", async () => {
    const [owner] = await database
      .insert(schema.users)
      .values({ email: "gerant@courriel.example", passwordHash: "x", role: "owner" })
      .returning();
    await database.update(schema.stylists).set({ userId: owner.id }).where(eq(schema.stylists.id, salon.ines.id));
    const { token } = await createSession(database, owner.id, NOW);
    await setStylistActive(database, { stylistId: salon.ines.id, active: false }, options);
    expect(await findSessionUser(database, token, NOW)).toMatchObject({ role: "owner" });
    await expect(renewStaffPassword(database, salon.ines.id)).rejects.toMatchObject({ name: "SalonError" });
  });

  it("remplace un mot de passe perdu et ferme les sessions", async () => {
    const { stylistId, credentials } = await addStylist(database, newcomer);
    const account = await login(credentials);
    if (!account.ok) throw new Error("connexion refusée");
    const { token } = await createSession(database, account.userId, NOW);
    const renewed = await renewStaffPassword(database, stylistId);
    expect(await login(credentials)).toMatchObject({ ok: false });
    expect(await login(renewed)).toMatchObject({ ok: true });
    expect(await findSessionUser(database, token, NOW)).toBeNull();
  });
});

describe("verrou d'équipe", () => {
  it("fait attendre toute écriture de présence pendant une réservation", async () => {
    const absence = await addTimeOff(database, vacation({ startsAt: at("2027-02-02", "0"), endsAt: at("2027-02-03", "0") }), options);
    const { ines, malo, cut } = salon;
    const writes: Record<string, () => Promise<unknown>> = {
      horaires: () => saveWorkingHours(database, { stylistId: malo.id, ranges: afternoons }, options),
      ouverture: () => saveOpeningHours(database, afternoons, options),
      absence: () => addTimeOff(database, vacation({ stylistId: malo.id }), options),
      retrait: () => removeTimeOff(database, absence.id),
      prestations: () => saveSkills(database, { stylistId: malo.id, serviceIds: [] }, options),
      activation: () => setStylistActive(database, { stylistId: malo.id, active: false }, options),
      catalogue: () =>
        saveService(database, { ...serviceInput(), id: cut.id, stylistIds: [ines.id] }, options),
    };
    for (const [name, write] of Object.entries(writes)) {
      let isDone = false;
      let pending: Promise<unknown> | undefined;
      await database.transaction(async (transaction) => {
        await lockTeam(transaction, "share");
        pending = write().then(() => (isDone = true));
        await new Promise((resolve) => setTimeout(resolve, 120));
        expect(isDone, name).toBe(false);
      });
      await pending;
      expect(isDone, name).toBe(true);
    }
  });

  it("empêche une réservation et un congé simultanés de se contredire", async () => {
    const results = await Promise.allSettled([book(), addTimeOff(database, vacation(), options)]);
    // L'un des deux passe ; l'autre voit son résultat et refuse.
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await findDisplaced(database, NOW)).toEqual([]);
  });
});

function serviceInput(overrides: Partial<ServiceInput> = {}): ServiceInput {
  return {
    categoryId: salon.cut.categoryId,
    name: "Coupe",
    description: "",
    durationMinutes: 45,
    bufferMinutes: 5,
    priceCents: 3200,
    stylistIds: [salon.ines.id, salon.malo.id],
    ...overrides,
  };
}

const namesIn = async () => (await getFullCatalogue(database))[0].services.map(({ name }) => name);

describe("catalogue", () => {
  it("crée en fin de liste, avec un identifiant d'adresse libre", async () => {
    const created = await saveService(database, serviceInput({ name: "Coupe" }), options);
    expect(created).toMatchObject({ slug: "coupe-2", active: true });
    expect(await namesIn()).toHaveLength(4);
    expect((await namesIn()).at(-1)).toBe("Coupe");
  });

  it("modifie sans réécrire les rendez-vous déjà pris", async () => {
    await book();
    await saveService(database, serviceInput({ id: salon.cut.id, name: "Coupe signature", priceCents: 4100 }), options);
    const [line] = await database.select().from(schema.appointmentLines);
    expect(line).toMatchObject({ name: "Coupe", priceCents: 3200 });
    expect(await namesIn()).toContain("Coupe signature");
  });

  it("refuse un coiffeur disparu", async () => {
    const unknown = "00000000-0000-4000-8000-000000000000";
    await expect(
      saveService(database, serviceInput({ stylistIds: [salon.ines.id, unknown] }), options),
    ).rejects.toMatchObject({ name: "SalonError" });
    expect(await namesIn()).toHaveLength(3);
  });

  it("ne supprime pas une prestation qui a servi, mais la désactive", async () => {
    await book();
    await expect(deleteService(database, salon.cut.id)).rejects.toThrow("désactivez-la");
    await setServiceActive(database, { id: salon.cut.id, active: false });
    await expect(book("15")).rejects.toMatchObject({ name: "BookingError" });
    await deleteService(database, salon.beard.id);
    expect(await namesIn()).not.toContain("Barbe");
  });

  it("change l'ordre, sans effet aux extrémités", async () => {
    const [first, second, ...rest] = await namesIn();
    const idOf = async (name: string) =>
      (await getFullCatalogue(database))[0].services.find((service) => service.name === name)!.id;
    await moveService(database, { id: await idOf(first), direction: "up" });
    expect(await namesIn()).toEqual([first, second, ...rest]);
    await moveService(database, { id: await idOf(first), direction: "down" });
    expect(await namesIn()).toEqual([second, first, ...rest]);
  });

  it("range deux ajouts simultanés l'un après l'autre", async () => {
    await Promise.all([
      saveService(database, serviceInput({ name: "Patine" }), options),
      saveService(database, serviceInput({ name: "Patine" }), options),
    ]);
    const added = (await database.select().from(schema.services)).filter(({ name }) => name === "Patine");
    expect(added.map(({ slug }) => slug).sort()).toEqual(["patine", "patine-2"]);
    expect(new Set(added.map(({ position }) => position)).size).toBe(2);
  });

  it("ne supprime qu'une catégorie vide", async () => {
    await expect(deleteCategory(database, salon.cut.categoryId)).rejects.toThrow("Déplacez");
    await saveCategory(database, { name: "Soins", description: "" });
    const empty = (await getFullCatalogue(database)).find(({ name }) => name === "Soins")!;
    await deleteCategory(database, empty.id);
    expect(await getFullCatalogue(database)).toHaveLength(1);
  });
});

it("ne compte que les absences encore à venir dans l'impact", async () => {
  await addTimeOff(
    database,
    vacation({ startsAt: new Date(NOW.getTime() - 5 * DAY), endsAt: new Date(NOW.getTime() - DAY) }),
    options,
  );
  await expect(book()).resolves.toMatchObject({ status: "confirmed" });
});

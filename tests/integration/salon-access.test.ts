import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import type { UserRole } from "@/db/schema";
import { FORBIDDEN_PATH, LOGIN_PATH, SESSION_COOKIE } from "@/lib/auth-routes";
import { createSession } from "@/server/auth/sessions";
import { createAppointment } from "@/server/booking/service";
import * as agendaActions from "@/server/salon/agenda-actions";
import * as catalogueActions from "@/server/salon/catalogue-actions";
import * as customerActions from "@/server/salon/customer-actions";
import * as settingsActions from "@/server/salon/settings-actions";
import * as teamActions from "@/server/salon/team-actions";
import { at } from "../support/planning";
import { createSalon, openTestDatabase, type TestSalon } from "../support/salon";

/** Cookie de la requête simulée : une vraie session, lue en base. */
const request = vi.hoisted(() => ({ token: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === SESSION_COOKIE && request.token ? { name, value: request.token } : undefined,
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirection ${path}`);
  },
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

const database = openTestDatabase();
let salon: TestSalon;
/** Rendez-vous d'Inès, loin dans l'avenir réel : ces actions lisent l'heure courante. */
let appointmentId: string;
let customerId: string;

const inThreeWeeks = () => {
  const date = new Date(Date.now() + 21 * 86_400_000);
  // Le mardi suivant : jour travaillé par les deux coiffeurs.
  while (date.getUTCDay() !== 2) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};
const DATE = inThreeWeeks();

async function enter(role: UserRole, stylistId?: string) {
  const [user] = await database
    .insert(schema.users)
    .values({ email: `${role}@courriel.example`, passwordHash: "x", role })
    .returning();
  if (stylistId) {
    await database.update(schema.stylists).set({ userId: user.id }).where(sql`id = ${stylistId}`);
  }
  request.token = (await createSession(database, user.id)).token;
}

beforeEach(async () => {
  request.token = undefined;
  salon = await createSalon(database);
  const appointment = await createAppointment(database, {
    serviceIds: [salon.cut.id],
    stylistId: salon.ines.id,
    startsAt: at(DATE, "10"),
    origin: "phone",
    customer: {
      kind: "guest",
      details: { firstName: "Jeanne", lastName: "Fabre", email: null, phone: "0612345678" },
    },
  });
  appointmentId = appointment.id;
  customerId = appointment.customerId;
});
afterAll(() => database.close());

/** Empreinte de tout ce que ces actions pourraient modifier. */
const snapshot = async () => ({
  settings: await database.select().from(schema.salonSettings),
  opening: await database.select().from(schema.openingHours),
  stylists: await database.select().from(schema.stylists),
  hours: await database.select().from(schema.workingHours),
  timeOff: await database.select().from(schema.timeOff),
  categories: await database.select().from(schema.serviceCategories),
  services: await database.select().from(schema.services),
  skills: await database.select().from(schema.stylistServices),
  customers: await database.select().from(schema.customers),
  appointments: await database.select().from(schema.appointments),
  passwords: await database.select({ hash: schema.users.passwordHash }).from(schema.users).where(sql`role = 'owner'`),
});

type Actions = Record<string, (input: never) => Promise<unknown>>;
const OWNER_ACTIONS: Actions = { ...catalogueActions, ...teamActions, ...settingsActions };
const STAFF_ACTIONS: Actions = { ...agendaActions, ...customerActions };

/** Entrées valables : sans contrôle de rôle, elles modifieraient la base. */
const validInputs = (): Record<string, unknown> => {
  const { ines, malo, cut, beard } = salon;
  const range = { weekday: 2, startMinute: 540, endMinute: 1080 };
  return {
    submitService: { id: cut.id, categoryId: cut.categoryId, name: "Coupe", description: "", durationMinutes: 45, bufferMinutes: 5, price: "1", stylistIds: [ines.id] },
    toggleService: { id: cut.id, active: false },
    removeService: beard.id,
    shiftService: { id: cut.id, direction: "down" },
    submitCategory: { name: "Pirate", description: "" },
    shiftCategory: { id: cut.categoryId, direction: "down" },
    removeCategory: cut.categoryId,
    submitWorkingHours: { stylistId: malo.id, ranges: [range] },
    submitTimeOff: { stylistId: malo.id, kind: "vacation", period: { from: DATE, to: DATE, start: null, end: null }, reason: "" },
    deleteTimeOff: malo.id,
    submitSkills: { stylistId: malo.id, serviceIds: [] },
    toggleStylist: { stylistId: malo.id, active: false },
    submitStylist: { firstName: "Pirate", lastName: "Fabre", title: "Barbier", email: "pirate@courriel.example" },
    renewPassword: malo.id,
    submitIdentity: { name: "Pirate", phone: "0612345678", email: "p@courriel.example", address: "Ici" },
    submitRules: { slotStepMinutes: 5, minNoticeMinutes: 0, horizonDays: 1, cancellationLimitMinutes: 0 },
    submitOpeningHours: { ranges: [range] },
    submitBooking: { customer: { kind: "existing", customerId }, serviceIds: [cut.id], stylistId: null, slot: { date: DATE, minutes: 600 }, origin: "phone", note: "" },
    moveAppointment: { id: appointmentId, stylistId: malo.id, slot: { date: DATE, minutes: 600 } },
    markAttendance: { id: appointmentId, status: "completed" },
    cancelBySalon: appointmentId,
    blockPeriod: { stylistId: malo.id, kind: "break", period: { from: DATE, to: DATE, start: 900, end: 960 }, reason: "" },
    unblockPeriod: malo.id,
    submitNotes: { id: customerId, notes: "Pirate" },
    submitCustomer: { id: customerId, firstName: "Pirate", lastName: "Fabre", email: "", phone: "" },
  };
};

const call = (actions: Actions, name: string) => {
  const inputs = validInputs();
  // Une action ajoutée sans entrée ici doit faire échouer le test, pas y échapper.
  expect(inputs, `entrée manquante pour ${name}`).toHaveProperty(name);
  return actions[name](inputs[name] as never);
};

describe("actions réservées au gérant", () => {
  it.each(Object.keys(OWNER_ACTIONS))("%s refuse un coiffeur, un client et un inconnu", async (name) => {
    const before = await snapshot();
    await expect(call(OWNER_ACTIONS, name)).rejects.toThrow(`redirection ${LOGIN_PATH}`);
    await enter("client");
    await expect(call(OWNER_ACTIONS, name)).rejects.toThrow(`redirection ${FORBIDDEN_PATH}`);
    await enter("staff");
    await expect(call(OWNER_ACTIONS, name)).rejects.toThrow(`redirection ${FORBIDDEN_PATH}`);
    expect(await snapshot()).toEqual(before);
  });

  it("acceptent le gérant", async () => {
    await enter("owner");
    for (const name of ["submitService", "submitWorkingHours", "submitIdentity"]) {
      await expect(call(OWNER_ACTIONS, name), name).resolves.toMatchObject({ ok: true });
    }
  });

  it("supportent un coiffeur coché deux fois", async () => {
    await enter("owner");
    const { cut, ines } = salon;
    const input = validInputs().submitService as Parameters<typeof catalogueActions.submitService>[0];
    const result = await catalogueActions.submitService({ ...input, id: cut.id, stylistIds: [ines.id, salon.malo.id, ines.id] });
    expect(result).toEqual({ ok: true });
  });

  it("rendent les rendez-vous touchés au lieu d'écrire", async () => {
    await enter("owner");
    const result = await teamActions.submitSkills({ stylistId: salon.ines.id, serviceIds: [] });
    expect(result).toMatchObject({ ok: false, displaced: [{ id: appointmentId }] });
  });
});

describe("actions de toute l'équipe", () => {
  it.each(Object.keys(STAFF_ACTIONS))("%s refuse un client et un inconnu", async (name) => {
    const before = await snapshot();
    await expect(call(STAFF_ACTIONS, name)).rejects.toThrow(`redirection ${LOGIN_PATH}`);
    await enter("client");
    await expect(call(STAFF_ACTIONS, name)).rejects.toThrow(`redirection ${FORBIDDEN_PATH}`);
    expect(await snapshot()).toEqual(before);
  });

  it("un coiffeur prend, déplace et annule un rendez-vous", async () => {
    await enter("staff", salon.malo.id);
    expect(await call(STAFF_ACTIONS, "submitBooking")).toMatchObject({ ok: true, stylistId: salon.malo.id });
    // Malo est pris à 10 h : le serveur refuse, même si l'écran l'a laissé passer.
    expect(await call(STAFF_ACTIONS, "moveAppointment")).toMatchObject({ ok: false });
    const later = { id: appointmentId, stylistId: salon.malo.id, slot: { date: DATE, minutes: 840 } };
    expect(await agendaActions.moveAppointment(later)).toEqual({ ok: true });
    expect(await call(STAFF_ACTIONS, "cancelBySalon")).toEqual({ ok: true });
  });

  it("un coiffeur ne bloque et ne libère que sa colonne", async () => {
    await enter("staff", salon.malo.id);
    const block = (stylistId: string) =>
      agendaActions.blockPeriod({ stylistId, kind: "break", period: { from: DATE, to: DATE, start: 900, end: 960 }, reason: "" });
    expect(await block(salon.ines.id)).toMatchObject({ ok: false });
    expect(await block(salon.malo.id)).toEqual({ ok: true });
    const [own] = await database.select().from(schema.timeOff);
    expect(await agendaActions.unblockPeriod(own.id)).toEqual({ ok: true });

    const day = { startsAt: at(DATE, "0"), endsAt: at(DATE, "23") };
    const [others, vacation, closure] = await database
      .insert(schema.timeOff)
      .values([
        { stylistId: salon.ines.id, kind: "break", ...day },
        { stylistId: salon.malo.id, kind: "vacation", ...day },
        { stylistId: null, kind: "closure", ...day },
      ])
      .returning();
    for (const { id } of [others, vacation, closure]) {
      expect(await agendaActions.unblockPeriod(id)).toMatchObject({ ok: false });
    }
    expect(await database.select().from(schema.timeOff)).toHaveLength(3);
  });

  it("demande un moyen de contact pour une fiche créée au téléphone", async () => {
    await enter("staff");
    const details = { firstName: "Paul", lastName: "Revol", email: "", phone: "" };
    const input = {
      customer: { kind: "guest" as const, details },
      serviceIds: [salon.cut.id],
      stylistId: salon.malo.id,
      slot: { date: DATE, minutes: 600 },
      note: "",
    };
    expect(await agendaActions.submitBooking({ ...input, origin: "phone" })).toMatchObject({
      ok: false,
      errors: { "customer.details.phone": expect.any(String) },
    });
    expect(await agendaActions.submitBooking({ ...input, origin: "walk_in" })).toMatchObject({ ok: true });
  });
});

describe("routes JSON de l'espace salon", async () => {
  const routes = {
    agenda: await import("@/app/api/salon/agenda/route"),
    planning: await import("@/app/api/salon/planning/route"),
    clients: await import("@/app/api/salon/clients/route"),
  };
  const read = (name: keyof typeof routes) =>
    routes[name].GET(new NextRequest(`http://localhost/api/salon/${name}?jour=${DATE}&q=fabre`));

  it.each(["agenda", "planning", "clients"] as const)("%s ne répond qu'à l'équipe", async (name) => {
    expect((await read(name)).status).toBe(401);
    await enter("client");
    expect((await read(name)).status).toBe(403);
    await enter("staff");
    const response = await read(name);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });
});

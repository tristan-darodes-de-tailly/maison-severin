import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { postgresError } from "@/db/errors";
import * as schema from "@/db/schema";
import { addMinutes, dayBounds } from "@/lib/time";
import { getAvailableDays, getDaySlots, getNextSlot } from "@/server/booking/availability";
import { getBookingCalendar, getRescheduleCalendar } from "@/server/booking/calendar";
import type { BookingErrorCode } from "@/server/booking/errors";
import {
  cancelAppointment,
  createAppointment,
  findByManageToken,
  lockTeam,
  rescheduleAppointment,
  setAttendance,
  type CreateAppointmentInput,
} from "@/server/booking/service";
import { at, times } from "../support/planning";
import { createSalon, openTestDatabase, type TestSalon } from "../support/salon";

const database = openTestDatabase();
const TUESDAY = "2027-01-12";
const WEDNESDAY = "2027-01-13";
const NOW = at("2027-01-09", "10");
const options = { now: NOW };

let salon: TestSalon;
beforeEach(async () => {
  salon = await createSalon(database);
});
afterAll(() => database.close());

const guest = (firstName = "Jeanne", email = `${firstName.toLowerCase()}@courriel.example`) => ({
  kind: "guest" as const,
  details: { firstName, lastName: "Fabre", email, phone: "0612345678" },
});

const booking = (overrides: Partial<CreateAppointmentInput> = {}): CreateAppointmentInput => ({
  serviceIds: [salon.cut.id],
  stylistId: salon.ines.id,
  startsAt: at(TUESDAY, "10"),
  customer: guest(),
  origin: "online",
  ...overrides,
});

const book = (overrides?: Partial<CreateAppointmentInput>, now = NOW) =>
  createAppointment(database, booking(overrides), { now });

const refusedWith = (code: BookingErrorCode) => ({ name: "BookingError", code });

const allAppointments = () => database.select().from(schema.appointments);

describe("création", () => {
  it("enregistre le rendez-vous, ses lignes et le client", async () => {
    const appointment = await book({
      serviceIds: [salon.cut.id, salon.beard.id],
      stylistId: salon.malo.id,
      customerNote: "Première visite",
    });
    expect(appointment).toMatchObject({
      status: "confirmed",
      origin: "online",
      anyStylist: false,
      totalPriceCents: 5000,
      customerNote: "Première visite",
      startsAt: at(TUESDAY, "10"),
      endsAt: at(TUESDAY, "11:05"),
      blockedUntil: at(TUESDAY, "11:15"),
    });
    expect(appointment.reference).toMatch(/^MS-[2-9A-HJKMNP-Z]{6}$/);

    const stored = await findByManageToken(database, appointment.manageToken);
    expect(stored?.lines.map((line) => line.name)).toEqual(["Coupe", "Barbe"]);
    expect(stored?.customer).toMatchObject({ firstName: "Jeanne", email: "jeanne@courriel.example" });
  });

  it("garde le prix et le nom d'origine quand le catalogue change", async () => {
    const { manageToken } = await book();
    await database
      .update(schema.services)
      .set({ name: "Coupe signature", priceCents: 9900 })
      .where(eq(schema.services.id, salon.cut.id));
    const stored = await findByManageToken(database, manageToken);
    expect(stored?.lines[0]).toMatchObject({ name: "Coupe", priceCents: 3200 });
    expect(stored?.totalPriceCents).toBe(3200);
  });

  it("retire le créneau des disponibilités, battement compris", async () => {
    await book();
    const slots = await getDaySlots(
      database,
      { serviceIds: [salon.cut.id], stylistId: salon.ines.id, date: TUESDAY },
      NOW,
    );
    // Occupé de 10 h à 10 h 50 : 9 h 15 ne laisse plus les 50 minutes voulues.
    expect(times(slots).slice(0, 3)).toEqual(["9:00", "11:00", "13:00"]);
  });

  it.each<[string, () => Partial<CreateAppointmentInput>, BookingErrorCode]>([
    ["hors horaires", () => ({ startsAt: at(TUESDAY, "17:30") }), "outside_hours"],
    ["pendant la pause", () => ({ startsAt: at(TUESDAY, "12") }), "outside_hours"],
    ["un jour de fermeture", () => ({ startsAt: at("2027-01-11", "10") }), "outside_hours"],
    ["hors grille", () => ({ startsAt: at(TUESDAY, "10:07") }), "off_grid"],
    ["au-delà de l'horizon", () => ({ startsAt: at("2027-04-06", "10") }), "too_far"],
    ["dans le passé", () => ({ startsAt: at("2027-01-08", "10") }), "too_soon"],
    ["coiffeur non qualifié", () => ({ serviceIds: [salon.beard.id] }), "not_qualified"],
    [
      "aucun coiffeur pour l'ensemble",
      () => ({ serviceIds: [salon.beard.id, salon.color.id], stylistId: null }),
      "not_qualified",
    ],
    [
      "prestation inconnue",
      () => ({ serviceIds: ["00000000-0000-4000-8000-000000000000"] }),
      "service_unavailable",
    ],
  ])("refuse : %s", async (_, overrides, code) => {
    await expect(book(overrides())).rejects.toMatchObject(refusedWith(code));
    expect(await allAppointments()).toHaveLength(0);
    expect(await database.select().from(schema.customers)).toHaveLength(0);
  });

  it("refuse une prestation désactivée", async () => {
    await database.update(schema.services).set({ active: false });
    await expect(book()).rejects.toMatchObject(refusedWith("service_unavailable"));
  });

  it("refuse pendant un congé et pendant une fermeture", async () => {
    const { start, end } = dayBounds(TUESDAY);
    await database.insert(schema.timeOff).values([
      { stylistId: salon.ines.id, kind: "vacation", startsAt: start, endsAt: end },
      {
        kind: "closure",
        startsAt: dayBounds(WEDNESDAY).start,
        endsAt: dayBounds(WEDNESDAY).end,
      },
    ]);
    await expect(book()).rejects.toMatchObject(refusedWith("stylist_absent"));
    await expect(book({ startsAt: at(WEDNESDAY, "10") })).rejects.toMatchObject(
      refusedWith("salon_closed"),
    );
  });

  it("laisse le salon noter un rendez-vous immédiat, sans courriel", async () => {
    const appointment = await book(
      {
        origin: "phone",
        customer: {
          kind: "guest",
          details: { firstName: "Paul", lastName: "Roux", email: null, phone: null },
        },
      },
      at(TUESDAY, "9:58"),
    );
    expect(appointment.origin).toBe("phone");
    expect(await database.select().from(schema.emails)).toHaveLength(0);
  });
});

describe("fiches clients", () => {
  it("rapproche un visiteur par courriel et nom, sans écraser la fiche", async () => {
    const first = await book();
    const second = await book({
      startsAt: at(WEDNESDAY, "10"),
      customer: {
        kind: "guest",
        details: {
          firstName: "JEANNE",
          lastName: "fabre",
          email: "jeanne@courriel.example",
          phone: "0699999999",
        },
      },
    });
    expect(second.customerId).toBe(first.customerId);
    const [customer] = await database.select().from(schema.customers);
    expect(customer).toMatchObject({ firstName: "Jeanne", email: "jeanne@courriel.example" });
  });

  it("distingue deux personnes qui partagent un courriel", async () => {
    const first = await book({ customer: guest("Jeanne", "famille@courriel.example") });
    const second = await book({
      startsAt: at(WEDNESDAY, "10"),
      customer: guest("Paul", "famille@courriel.example"),
    });
    expect(second.customerId).not.toBe(first.customerId);
  });

  it("utilise toujours la même fiche pour un compte", async () => {
    const [user] = await database
      .insert(schema.users)
      .values({ email: "jeanne@courriel.example", passwordHash: "x" })
      .returning();
    const customer = { ...guest(), kind: "account" as const, userId: user.id };
    const first = await book({ customer });
    const second = await book({ customer, startsAt: at(WEDNESDAY, "10") });
    expect(second.customerId).toBe(first.customerId);
  });
});

describe("sans préférence", () => {
  it("attribue le coiffeur le moins chargé du jour", async () => {
    await book({ startsAt: at(TUESDAY, "14") });
    const appointment = await book({ stylistId: null });
    expect(appointment).toMatchObject({ stylistId: salon.malo.id, anyStylist: true });
  });

  it("se rabat sur le seul coiffeur libre", async () => {
    await book({ stylistId: salon.malo.id, startsAt: at(TUESDAY, "10"), customer: guest("Paul") });
    await book({ stylistId: salon.ines.id, startsAt: at(TUESDAY, "14") });
    await book({ stylistId: salon.ines.id, startsAt: at(TUESDAY, "15") });
    const appointment = await book({ stylistId: null });
    expect(appointment.stylistId).toBe(salon.ines.id);
  });

  it("refuse quand toute l'équipe est prise", async () => {
    await book();
    await book({ stylistId: salon.malo.id, customer: guest("Paul") });
    await expect(book({ stylistId: null })).rejects.toMatchObject(refusedWith("slot_taken"));
  });
});

describe("validations simultanées", () => {
  const settle = async (attempts: Promise<unknown>[]) => {
    const results = await Promise.allSettled(attempts);
    return {
      booked: results.filter((result) => result.status === "fulfilled"),
      errors: results.flatMap((result) => (result.status === "rejected" ? [result.reason] : [])),
    };
  };

  it("n'accepte qu'une des deux demandes sur le même créneau", async () => {
    // Répété : l'ordre d'arrivée varie d'une fois à l'autre.
    for (let round = 0; round < 10; round++) {
      const startsAt = at(round < 5 ? TUESDAY : WEDNESDAY, `${[9, 10, 13, 14, 15][round % 5]}`);
      const { booked, errors } = await settle([
        book({ startsAt, customer: guest("Jeanne") }),
        book({ startsAt, customer: guest("Paul") }),
      ]);
      expect(booked).toHaveLength(1);
      expect(errors).toEqual([expect.objectContaining(refusedWith("slot_taken"))]);
      expect(await allAppointments()).toHaveLength(round + 1);
    }
  });

  it("refuse aussi un chevauchement partiel", async () => {
    const { booked, errors } = await settle([
      book({ startsAt: at(TUESDAY, "10") }),
      book({ startsAt: at(TUESDAY, "10:30"), customer: guest("Paul") }),
    ]);
    expect(booked).toHaveLength(1);
    expect(errors[0]).toMatchObject(refusedWith("slot_taken"));
  });

  it("répartit deux demandes sans préférence entre les deux coiffeurs", async () => {
    const { booked } = await settle([
      book({ stylistId: null, customer: guest("Jeanne") }),
      book({ stylistId: null, customer: guest("Paul") }),
    ]);
    expect(booked).toHaveLength(2);
    const stylistIds = (await allAppointments()).map((appointment) => appointment.stylistId);
    expect(new Set(stylistIds)).toEqual(new Set([salon.ines.id, salon.malo.id]));
  });

  it("n'enregistre qu'une fois un formulaire envoyé deux fois sans préférence", async () => {
    const { booked, errors } = await settle([book({ stylistId: null }), book({ stylistId: null })]);
    expect(booked).toHaveLength(1);
    expect(errors).toEqual([expect.objectContaining(refusedWith("already_booked"))]);
    expect(await allAppointments()).toHaveLength(1);
  });

  it("laisse le salon prendre deux rendez-vous simultanés pour une même fiche", async () => {
    await book();
    await expect(book({ stylistId: salon.malo.id, origin: "phone" })).resolves.toBeDefined();
  });

  it("tient sous dix demandes pour deux coiffeurs", async () => {
    const { booked, errors } = await settle(
      Array.from({ length: 10 }, (_, index) =>
        book({ stylistId: null, customer: guest("Jeanne", `client${index}@courriel.example`) }),
      ),
    );
    expect(booked).toHaveLength(2);
    expect(errors).toHaveLength(8);
    for (const error of errors) expect(error).toMatchObject({ name: "BookingError" });
  });

  it("traite proprement le refus de la contrainte d'exclusion", async () => {
    // Un rendez-vous est écrit sans passer par le service ni par ses verrous. Il
    // reste invisible pendant la vérification, puis validé avant l'insertion.
    const [customer] = await database
      .insert(schema.customers)
      .values({ firstName: "Paul", lastName: "Roux" })
      .returning();
    let pending: Promise<unknown> | undefined;
    await database.transaction(async (transaction) => {
      await transaction.insert(schema.appointments).values({
        reference: "MS-DIRECT",
        manageToken: "direct",
        customerId: customer.id,
        stylistId: salon.ines.id,
        startsAt: at(TUESDAY, "10:30"),
        endsAt: at(TUESDAY, "11"),
        blockedUntil: at(TUESDAY, "11"),
        origin: "phone",
        totalPriceCents: 0,
      });
      pending = book().catch((error: unknown) => error);
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(await pending).toMatchObject(refusedWith("slot_taken"));
    expect(await allAppointments()).toHaveLength(1);
  });

  it("interdit le chevauchement dans la base elle-même", async () => {
    const appointment = await book();
    const copy = {
      ...appointment,
      id: undefined,
      reference: "MS-COPIE2",
      manageToken: "copie",
      startsAt: at(TUESDAY, "10:45"),
      endsAt: at(TUESDAY, "11:30"),
      blockedUntil: at(TUESDAY, "11:35"),
    };
    // Le client est parti à 10 h 45, mais le battement court jusqu'à 10 h 50.
    const error = await database.insert(schema.appointments).values(copy).catch((e: unknown) => e);
    expect(postgresError(error)).toEqual({
      code: "23P01",
      constraint: "appointments_no_overlap",
    });
    await database
      .insert(schema.appointments)
      .values({ ...copy, startsAt: at(TUESDAY, "10:50") });
  });

  it("attend la fin d'une modification de planning avant de réserver", async () => {
    const { start, end } = dayBounds(TUESDAY);
    let pending: Promise<unknown> | undefined;
    await database.transaction(async (transaction) => {
      await lockTeam(transaction, "update");
      pending = book().catch((error: unknown) => error);
      await new Promise((resolve) => setTimeout(resolve, 150));
      await transaction
        .insert(schema.timeOff)
        .values({ stylistId: salon.ines.id, kind: "absence", startsAt: start, endsAt: end });
    });
    expect(await pending).toMatchObject(refusedWith("stylist_absent"));
  });
});

describe("déplacement", () => {
  it("change l'heure et le coiffeur en gardant référence, lien et prix", async () => {
    const before = await book();
    const after = await rescheduleAppointment(
      database,
      {
        appointmentId: before.id,
        startsAt: at(WEDNESDAY, "15"),
        stylistId: salon.malo.id,
        channel: "client",
      },
      options,
    );
    expect(after).toMatchObject({
      reference: before.reference,
      manageToken: before.manageToken,
      totalPriceCents: 3200,
      stylistId: salon.malo.id,
      startsAt: at(WEDNESDAY, "15"),
      endsAt: at(WEDNESDAY, "15:45"),
      blockedUntil: at(WEDNESDAY, "15:50"),
    });
    await expect(book({ customer: guest("Paul") })).resolves.toBeDefined();
  });

  it("n'emmène pas le rendez-vous chez un coiffeur qui ne réalise pas la prestation", async () => {
    const { id } = await book({ serviceIds: [salon.beard.id], stylistId: salon.malo.id });
    for (const channel of ["client", "salon"] as const) {
      const move = rescheduleAppointment(
        database,
        { appointmentId: id, startsAt: at(WEDNESDAY, "15"), stylistId: salon.ines.id, channel },
        options,
      );
      await expect(move).rejects.toMatchObject(refusedWith("not_qualified"));
    }
  });

  it("peut chevaucher son propre horaire d'origine", async () => {
    const { id } = await book();
    const moved = await rescheduleAppointment(
      database,
      { appointmentId: id, startsAt: at(TUESDAY, "10:15"), channel: "client" },
      options,
    );
    expect(moved.startsAt).toEqual(at(TUESDAY, "10:15"));
  });

  it("ne met pas le client en deux endroits à la fois", async () => {
    await book();
    const { id } = await book({ stylistId: salon.malo.id, startsAt: at(TUESDAY, "14") });
    const move = (channel: "client" | "salon") =>
      rescheduleAppointment(database, { appointmentId: id, startsAt: at(TUESDAY, "10:30"), channel }, options);
    await expect(move("client")).rejects.toMatchObject(refusedWith("already_booked"));
    await expect(move("salon")).resolves.toBeDefined();
  });

  it("refuse un créneau pris et laisse le rendez-vous en place", async () => {
    const { id } = await book();
    await book({ startsAt: at(TUESDAY, "14"), customer: guest("Paul") });
    await expect(
      rescheduleAppointment(
        database,
        { appointmentId: id, startsAt: at(TUESDAY, "14:15"), channel: "salon" },
        options,
      ),
    ).rejects.toMatchObject(refusedWith("slot_taken"));
    const [unchanged] = await database
      .select()
      .from(schema.appointments)
      .where(eq(schema.appointments.id, id));
    expect(unchanged.startsAt).toEqual(at(TUESDAY, "10"));
  });

  it("n'accepte qu'un des deux déplacements simultanés vers le même créneau", async () => {
    const first = await book();
    const second = await book({ startsAt: at(TUESDAY, "14"), customer: guest("Paul") });
    const results = await Promise.allSettled(
      [first, second].map(({ id }) =>
        rescheduleAppointment(
          database,
          { appointmentId: id, startsAt: at(WEDNESDAY, "10"), channel: "client" },
          options,
        ),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("garde le coiffeur prévu même si la prestation a quitté le catalogue", async () => {
    const { id } = await book();
    await database.delete(schema.services).where(eq(schema.services.id, salon.cut.id));
    const move = (stylistId?: string) =>
      rescheduleAppointment(
        database,
        { appointmentId: id, startsAt: at(TUESDAY, "16"), stylistId, channel: "salon" },
        options,
      );
    await expect(move(salon.malo.id)).rejects.toMatchObject(refusedWith("not_qualified"));
    await expect(move()).resolves.toMatchObject({ stylistId: salon.ines.id });
  });

  it("n'écrit rien si l'horaire ne change pas", async () => {
    const { id } = await book();
    await rescheduleAppointment(
      database,
      { appointmentId: id, startsAt: at(TUESDAY, "10"), channel: "client" },
      options,
    );
    const messages = await database.select().from(schema.emails);
    expect(messages.map((message) => message.kind).sort()).toEqual(["confirmation", "reminder"]);
  });
});

describe("annulation", () => {
  // Rendez-vous mardi à 10 h, limite de 12 heures : lundi à 22 h.
  const cancel = (appointmentId: string, now: Date, channel: "client" | "salon" = "client") =>
    cancelAppointment(database, { appointmentId, channel }, { now });

  it("accepte le client jusqu'à la limite incluse", async () => {
    const { id } = await book();
    const cancelled = await cancel(id, at("2027-01-11", "22"));
    expect(cancelled).toMatchObject({ status: "cancelled", cancelledBy: "client" });
  });

  it("refuse le client passé la limite, pour annuler comme pour déplacer", async () => {
    const { id } = await book();
    const late = addMinutes(at("2027-01-11", "22"), 1);
    await expect(cancel(id, late)).rejects.toMatchObject(refusedWith("too_late_to_change"));
    await expect(
      rescheduleAppointment(
        database,
        { appointmentId: id, startsAt: at(WEDNESDAY, "10"), channel: "client" },
        { now: late },
      ),
    ).rejects.toMatchObject(refusedWith("too_late_to_change"));
  });

  it("suit la limite réglée par le salon", async () => {
    await database.update(schema.salonSettings).set({ cancellationLimitMinutes: 60 });
    const { id } = await book();
    await expect(cancel(id, at(TUESDAY, "9"))).resolves.toMatchObject({ status: "cancelled" });
  });

  it("laisse le salon annuler à tout moment", async () => {
    const { id } = await book();
    const cancelled = await cancel(id, at(TUESDAY, "9:55"), "salon");
    expect(cancelled.cancelledBy).toBe("salon");
  });

  it("libère le créneau", async () => {
    const { id } = await book();
    await cancel(id, NOW);
    await expect(book({ customer: guest("Paul") })).resolves.toMatchObject({ status: "confirmed" });
  });

  it("refuse d'annuler deux fois et signale un rendez-vous inconnu", async () => {
    const { id } = await book();
    await cancel(id, NOW);
    await expect(cancel(id, NOW)).rejects.toMatchObject(refusedWith("not_modifiable"));
    await expect(cancel("00000000-0000-4000-8000-000000000000", NOW)).rejects.toMatchObject(
      refusedWith("not_found"),
    );
  });
});

describe("pointage", () => {
  const mark = (appointmentId: string, status: "confirmed" | "completed" | "no_show", now: Date) =>
    setAttendance(database, { appointmentId, status }, { now });

  it("attend le début du rendez-vous et permet de corriger une erreur", async () => {
    const { id } = await book();
    await expect(mark(id, "completed", NOW)).rejects.toMatchObject(refusedWith("not_started"));
    const after = at(TUESDAY, "11");
    await expect(mark(id, "no_show", after)).resolves.toMatchObject({ status: "no_show" });
    await expect(mark(id, "completed", after)).resolves.toMatchObject({ status: "completed" });
    await expect(mark(id, "confirmed", after)).resolves.toMatchObject({ status: "confirmed" });
  });

  it("ne ressuscite pas un rendez-vous annulé", async () => {
    const { id } = await book();
    await cancelAppointment(database, { appointmentId: id, channel: "salon" }, options);
    await expect(mark(id, "confirmed", NOW)).rejects.toMatchObject(
      refusedWith("invalid_transition"),
    );
  });

  it("empêche un client de déplacer un rendez-vous déjà honoré", async () => {
    const { id } = await book();
    await mark(id, "completed", at(TUESDAY, "11"));
    await expect(
      rescheduleAppointment(
        database,
        { appointmentId: id, startsAt: at(WEDNESDAY, "10"), channel: "salon" },
        options,
      ),
    ).rejects.toMatchObject(refusedWith("not_modifiable"));
  });
});

describe("boîte d'envoi", () => {
  const messagesOf = (appointmentId: string) =>
    database
      .select()
      .from(schema.emails)
      .where(eq(schema.emails.appointmentId, appointmentId))
      .orderBy(schema.emails.createdAt, schema.emails.scheduledFor);

  it("rédige la confirmation et programme le rappel la veille", async () => {
    const appointment = await book();
    const [confirmation, reminder] = await messagesOf(appointment.id);
    expect(confirmation).toMatchObject({
      kind: "confirmation",
      recipientEmail: "jeanne@courriel.example",
      subject: "Rendez-vous confirmé, mardi 12 janvier 2027 à 10:00",
      scheduledFor: NOW,
    });
    expect(confirmation.text).toContain(appointment.reference);
    expect(confirmation.html).toContain(`/rendez-vous/${appointment.manageToken}`);
    expect(reminder).toMatchObject({ kind: "reminder", scheduledFor: at("2027-01-11", "10") });
  });

  it("remplace le rappel lors d'un déplacement et l'écarte lors d'une annulation", async () => {
    const { id } = await book();
    await rescheduleAppointment(
      database,
      { appointmentId: id, startsAt: at(WEDNESDAY, "10"), channel: "client" },
      { now: addMinutes(NOW, 10) },
    );
    const queuedReminders = () =>
      database
        .select()
        .from(schema.emails)
        .where(and(eq(schema.emails.kind, "reminder"), eq(schema.emails.status, "queued")));
    expect((await queuedReminders()).map((message) => message.scheduledFor)).toEqual([
      at(TUESDAY, "10"),
    ]);

    await cancelAppointment(
      database,
      { appointmentId: id, channel: "client" },
      { now: addMinutes(NOW, 20) },
    );
    expect(await queuedReminders()).toHaveLength(0);
    expect((await messagesOf(id)).map((message) => message.kind)).toEqual([
      "confirmation",
      "reminder",
      "reschedule",
      "reminder",
      "cancellation",
    ]);
  });

  it("n'annonce pas l'annulation d'un rendez-vous déjà passé", async () => {
    const { id } = await book();
    await cancelAppointment(
      database,
      { appointmentId: id, channel: "salon" },
      { now: at(WEDNESDAY, "9") },
    );
    const sent = await database.select().from(schema.emails).where(eq(schema.emails.appointmentId, id));
    expect(sent.map(({ kind }) => kind)).not.toContain("cancellation");
  });

  it("ne programme pas de rappel à moins de 24 heures", async () => {
    const { id } = await book({}, at("2027-01-11", "15"));
    expect((await messagesOf(id)).map((message) => message.kind)).toEqual(["confirmation"]);
  });
});

describe("lecture des disponibilités", () => {
  it("compte les créneaux par jour et trouve le prochain", async () => {
    const query = { serviceIds: [salon.color.id], stylistId: null };
    const days = await getAvailableDays(
      database,
      { ...query, from: "2027-01-11", to: TUESDAY },
      NOW,
    );
    expect(days[0]).toEqual({ date: "2027-01-11", slotCount: 0 });
    expect(days[1].slotCount).toBeGreaterThan(0);
    // Samedi à 10 h, délai de 2 heures : la pause passe, puis 13 h convient.
    expect((await getNextSlot(database, query, NOW))?.start).toEqual(at("2027-01-09", "13"));
  });

  it("donne au sélecteur les créneaux de chaque coiffeur, en heures du salon", async () => {
    await book({ startsAt: at(TUESDAY, "9") });
    const { days } = await getBookingCalendar(database, [salon.cut.id], NOW);
    const tuesday = days.find((day) => day.date === TUESDAY)!;
    expect(days).toHaveLength(61);
    expect(tuesday.present).toEqual(["ines", "malo"]);
    expect(tuesday.slots[0]).toEqual({ minutes: 540, stylists: ["malo"] });
    expect(tuesday.slots.find((slot) => slot.minutes === 600)?.stylists).toEqual(["ines", "malo"]);
    expect(days.find((day) => day.date === "2027-01-10")).toEqual({
      date: "2027-01-10",
      isOpen: false,
      present: [],
      slots: [],
    });
  });

  it("rend son propre créneau au rendez-vous que l'on déplace", async () => {
    const appointment = await book({ startsAt: at(TUESDAY, "9") });
    const { days } = await getRescheduleCalendar(database, appointment, NOW);
    const tuesday = days.find((day) => day.date === TUESDAY)!;
    expect(tuesday.slots[0]).toEqual({ minutes: 540, stylists: ["ines", "malo"] });
  });

  it("ne donne au porteur du lien ni téléphone ni compte", async () => {
    const { manageToken } = await book();
    const found = await findByManageToken(database, manageToken);
    expect(found?.customer).toEqual({ firstName: "Jeanne", email: "jeanne@courriel.example" });
    expect(found?.stylist).toEqual({ slug: "ines", firstName: "Inès", active: true });
  });

  it("refuse un jeton de gestion mal formé ou inconnu", async () => {
    await book();
    expect(await findByManageToken(database, "' or 1=1")).toBeNull();
    expect(await findByManageToken(database, "a".repeat(43))).toBeNull();
  });
});

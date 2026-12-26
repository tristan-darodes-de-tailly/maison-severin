import { describe, expect, it } from "vitest";
import {
  hoursOf,
  loadOf,
  markOf,
  minutesAt,
  nearestStart,
  QUARTER_HEIGHT,
  refusalOf,
  topOf,
  zonesOf,
} from "@/components/salon/agenda/geometry";
import { judgeSlot, nearestFree, quartersOf } from "@/components/salon/agenda/slot-check";
import { agendaHref, agendaRange, readAgendaView } from "@/lib/agenda-link";
import type { AgendaAppointment, AgendaData } from "@/server/salon/agenda";
import { at, between, clock, everyDay, planning, stylist } from "../support/planning";

const TUESDAY = "2027-01-12";
const NOW = at(TUESDAY, "8");
const hours = { startMinute: clock("9"), endMinute: clock("19") };

function appointment(overrides: Partial<AgendaAppointment> = {}): AgendaAppointment {
  const start = overrides.start ?? at(TUESDAY, "10").getTime();
  return {
    id: "rdv",
    reference: "MS-TEST",
    status: "confirmed",
    origin: "phone",
    anyStylist: false,
    stylistId: "ines",
    start,
    end: start + 45 * 60_000,
    blockedUntil: start + 60 * 60_000,
    customer: { id: "c", firstName: "Jeanne", lastName: "Fabre", phone: null, email: null, notes: "" },
    lines: [{ name: "Coupe", serviceId: "coupe", durationMinutes: 45, priceCents: 3200 }],
    totalPriceCents: 3200,
    customerNote: "",
    cancelledBy: null,
    emails: [],
    ...overrides,
  };
}

function agenda(overrides: Partial<AgendaData> = {}): AgendaData {
  return {
    from: TUESDAY,
    to: TUESDAY,
    today: TUESDAY,
    readAt: NOW.getTime(),
    stylists: [],
    planning: planning({
      stylists: [
        stylist("ines", { workingHours: everyDay(["9", "12"], ["13", "18"]) }),
        stylist("malo", { serviceIds: ["barbe"] }),
      ],
    }),
    appointments: [appointment()],
    absences: [],
    ...overrides,
  };
}

const column = (stylistId = "ines") => ({ key: stylistId, date: TUESDAY, stylistId });

describe("grille de l'agenda", () => {
  it("place une heure au quart d'heure près", () => {
    expect(topOf(at(TUESDAY, "10").getTime(), hours)).toBe(4 * QUARTER_HEIGHT);
    expect(minutesAt(4 * QUARTER_HEIGHT + 5, hours)).toBe(clock("10"));
    expect(minutesAt(-30, hours)).toBe(clock("9"));
    expect(minutesAt(100_000, hours)).toBe(clock("18:45"));
  });

  it("aimante un déplacement au quart d'heure le plus proche", () => {
    expect(nearestStart(4 * QUARTER_HEIGHT + 11, hours)).toBe(clock("10"));
    expect(nearestStart(4 * QUARTER_HEIGHT + 13, hours)).toBe(clock("10:15"));
  });

  it("s'élargit à un rendez-vous hors des heures d'ouverture", () => {
    const early = appointment({ start: at(TUESDAY, "7:30").getTime() });
    expect(hoursOf(agenda(), [TUESDAY])).toEqual(hours);
    expect(hoursOf(agenda({ appointments: [early] }), [TUESDAY]).startMinute).toBe(clock("7"));
    const cancelled = { ...early, status: "cancelled" as const };
    expect(hoursOf(agenda({ appointments: [cancelled] }), [TUESDAY])).toEqual(hours);
  });

  it("explique tout ce qui n'est pas du temps de travail", () => {
    const zones = zonesOf(agenda(), column(), hours);
    expect(zones.map(({ kind, start, end }) => ({ kind, start, end }))).toEqual([
      { kind: "break", ...between(TUESDAY, "12", "13") },
      { kind: "off", ...between(TUESDAY, "18", "19") },
    ]);
  });

  it("mesure le temps réservé, battement compris", () => {
    expect(loadOf(agenda(), column())).toEqual({ count: 1, rate: 1 / 8 });
    const cancelled = agenda({ appointments: [appointment({ status: "cancelled" })] });
    expect(loadOf(cancelled, column())).toEqual({ count: 0, rate: 0 });
  });
});

describe("contrôle d'un déplacement", () => {
  const move = (stylistId: string, time: string, others: AgendaAppointment[] = []) =>
    refusalOf(
      agenda().planning,
      [appointment(), ...others],
      appointment(),
      { stylistId, start: at(TUESDAY, time).getTime() },
      NOW,
    );

  it("ignore la place qu'il occupe déjà", () => {
    expect(move("ines", "10:15")).toBeNull();
  });
  it("refuse une place prise, une pause et une prestation non réalisée", () => {
    const other = appointment({ id: "autre", start: at(TUESDAY, "14").getTime() });
    expect(move("ines", "13:15", [other])).toBe("slot_taken");
    expect(move("ines", "11:30")).toBe("outside_hours");
    expect(move("malo", "10")).toBe("not_qualified");
  });
  it("laisse un coiffeur garder un rendez-vous dont il ne fait plus la prestation", () => {
    const kept = appointment({ stylistId: "malo" });
    const target = { stylistId: "malo", start: at(TUESDAY, "9:30").getTime() };
    expect(refusalOf(agenda().planning, [kept], kept, target, NOW)).toBeNull();
  });
});

describe("signalements", () => {
  it("demande de pointer un rendez-vous terminé", () => {
    expect(markOf(agenda(), appointment(), at(TUESDAY, "10:30").getTime())).toBeNull();
    expect(markOf(agenda(), appointment(), at(TUESDAY, "10:45").getTime())).toBe("to_check");
    const done = appointment({ status: "completed" });
    expect(markOf(agenda(), done, at(TUESDAY, "15").getTime())).toBeNull();
  });
  it("signale un rendez-vous tombé hors des horaires", () => {
    const misplaced = appointment({ start: at(TUESDAY, "12:15").getTime() });
    expect(markOf(agenda(), misplaced, NOW.getTime())).toBe("to_replace");
    expect(markOf(agenda(), appointment(), NOW.getTime())).toBeNull();
  });
  it("signale une prestation retirée au coiffeur", () => {
    expect(markOf(agenda(), appointment({ stylistId: "malo" }), NOW.getTime())).toBe("to_replace");
  });
});

describe("saisie d'une heure", () => {
  const demand = { serviceIds: ["coupe"], blockedMinutes: 60 };
  const busy = planning({
    stylists: [stylist("ines", { appointments: [between(TUESDAY, "10", "11")] })],
  });
  const judge = (stylistId: string | null, time: string) =>
    judgeSlot(busy, demand, { date: TUESDAY, stylistId, minutes: clock(time) }, NOW);

  it("dit qui prendra le rendez-vous", () => {
    expect(judge(null, "9")).toEqual({ kind: "free", stylistId: "ines" });
    expect(judge("ines", "11")).toEqual({ kind: "free", stylistId: "ines" });
  });
  it("nomme la plage qui gêne", () => {
    expect(judge("ines", "9:30")).toEqual({
      kind: "refused",
      message: "Un rendez-vous occupe déjà 10:00 – 11:00.",
    });
    expect(judge(null, "9:30")).toMatchObject({ kind: "refused" });
  });
  it("propose les quarts d'heure d'ouverture et les heures les plus proches", () => {
    const quarters = quartersOf(busy, TUESDAY);
    expect(quarters[0]).toBe(clock("9"));
    expect(quarters.at(-1)).toBe(clock("18:45"));
    expect(nearestFree([540, 600, 660, 900], 640, 2)).toEqual([600, 660]);
    expect(nearestFree([540, 600, 660], null, 2)).toEqual([540, 600]);
  });
});

describe("adresse de l'agenda", () => {
  it("se relit telle qu'elle s'écrit", () => {
    const view = { date: TUESDAY, mode: "week" as const, stylist: "malo" };
    const url = new URL(agendaHref(view), "http://localhost");
    expect(readAgendaView(url.searchParams)).toEqual(view);
    expect(agendaHref({})).toBe("/salon/agenda");
  });
  it("ignore une date impossible", () => {
    expect(readAgendaView(new URLSearchParams("jour=2027-02-30")).date).toBeNull();
  });
  it("lit la semaine du lundi au dimanche", () => {
    expect(agendaRange("week", TUESDAY)).toEqual({ from: "2027-01-11", to: "2027-01-17" });
    expect(agendaRange("week", "2027-01-17")).toEqual({ from: "2027-01-11", to: "2027-01-17" });
  });
});

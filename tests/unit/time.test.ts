import { describe, expect, it } from "vitest";
import {
  addDays,
  dayBounds,
  daysBetween,
  fromLocal,
  HOUR,
  isLocalDate,
  toLocal,
  weekdayOf,
} from "@/lib/time";

const iso = (date: Date) => date.toISOString();

describe("dates de calendrier", () => {
  it("numérote les jours de lundi (1) à dimanche (7)", () => {
    expect(weekdayOf("2027-01-04")).toBe(1);
    expect(weekdayOf("2027-01-09")).toBe(6);
    expect(weekdayOf("2027-01-10")).toBe(7);
  });

  it("ajoute des jours en passant les mois, les années et les 29 février", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("compte les jours sans être perturbé par les changements d'heure", () => {
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(daysBetween("2027-10-30", "2027-11-01")).toBe(2);
    expect(daysBetween("2027-01-02", "2027-01-01")).toBe(-1);
  });

  it("reconnaît les dates réelles", () => {
    expect(isLocalDate("2027-02-28")).toBe(true);
    expect(isLocalDate("2027-02-30")).toBe(false);
    expect(isLocalDate("28/02/2027")).toBe(false);
    expect(isLocalDate("2027-2-8")).toBe(false);
  });

  it("refuse une date impossible", () => {
    expect(() => weekdayOf("2027-02-30")).toThrow(RangeError);
  });
});

describe("heure locale vers instant", () => {
  it("applique l'heure d'hiver et l'heure d'été de Paris", () => {
    expect(iso(fromLocal("2027-01-05", 9 * 60))).toBe("2027-01-05T08:00:00.000Z");
    expect(iso(fromLocal("2027-07-06", 9 * 60))).toBe("2027-07-06T07:00:00.000Z");
  });

  it("accepte 1440 minutes comme fin de journée", () => {
    expect(iso(fromLocal("2027-01-05", 1440))).toBe(iso(fromLocal("2027-01-06", 0)));
  });

  it("change de décalage au bon moment le dimanche du passage à l'heure d'été", () => {
    expect(iso(fromLocal("2027-03-28", 119))).toBe("2027-03-28T00:59:00.000Z");
    expect(iso(fromLocal("2027-03-28", 180))).toBe("2027-03-28T01:00:00.000Z");
    expect(iso(fromLocal("2027-03-28", 9 * 60))).toBe("2027-03-28T07:00:00.000Z");
  });

  it("ramène une heure inexistante à l'instant du changement", () => {
    for (const minutes of [120, 121, 150, 179]) {
      expect(iso(fromLocal("2027-03-28", minutes))).toBe("2027-03-28T01:00:00.000Z");
    }
  });

  it("choisit la première occurrence d'une heure doublée", () => {
    expect(iso(fromLocal("2027-10-31", 150))).toBe("2027-10-31T00:30:00.000Z");
    expect(iso(fromLocal("2027-10-31", 180))).toBe("2027-10-31T02:00:00.000Z");
  });
});

describe("instant vers heure locale", () => {
  it("rend la date, les minutes et le jour du salon", () => {
    expect(toLocal(new Date("2027-01-05T08:15:00Z"))).toEqual({
      date: "2027-01-05",
      minutes: 555,
      weekday: 2,
    });
  });

  it("bascule de date à minuit, heure de Paris", () => {
    expect(toLocal(new Date("2027-07-06T22:00:00Z")).date).toBe("2027-07-07");
    expect(toLocal(new Date("2027-07-06T21:59:59Z")).date).toBe("2027-07-06");
  });

  it("fait l'aller-retour sur une année entière d'heures d'ouverture", () => {
    for (let date = "2027-01-01"; date < "2028-01-01"; date = addDays(date, 1)) {
      for (let minutes = 9 * 60; minutes <= 19 * 60; minutes += 60) {
        const local = toLocal(fromLocal(date, minutes));
        expect(local.date).toBe(date);
        expect(local.minutes).toBe(minutes);
      }
    }
  });
});

describe("bornes d'une journée", () => {
  const length = (date: string) => {
    const { start, end } = dayBounds(date);
    return (end.getTime() - start.getTime()) / HOUR;
  };

  it("dure 23, 24 ou 25 heures", () => {
    expect(length("2027-03-28")).toBe(23);
    expect(length("2027-06-01")).toBe(24);
    expect(length("2027-10-31")).toBe(25);
  });
});

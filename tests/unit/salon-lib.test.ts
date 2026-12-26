import { describe, expect, it } from "vitest";
import { formatLocalDate, formatLocalDateShort, slugify } from "@/lib/format";
import { periodOf } from "@/lib/period";
import { fieldErrors, period, priceInEuros, weeklyRanges } from "@/lib/validation";
import { at, clock } from "../support/planning";

describe("périodes", () => {
  it("compare le mois en cours aux mêmes jours du mois précédent", () => {
    expect(periodOf("mois", "2027-01-12")).toMatchObject({
      from: "2027-01-01",
      to: "2027-01-12",
      previous: { from: "2026-12-01", to: "2026-12-12" },
    });
  });
  it("ne déborde pas d'un mois plus court", () => {
    expect(periodOf("mois", "2027-03-31").previous).toEqual({ from: "2027-02-01", to: "2027-02-28" });
  });
  it("prend le mois dernier en entier", () => {
    expect(periodOf("mois-dernier", "2027-03-05")).toMatchObject({
      from: "2027-02-01",
      to: "2027-02-28",
      previous: { from: "2027-01-01", to: "2027-01-31" },
    });
  });
  it("compte trente jours, puis les trente d'avant", () => {
    expect(periodOf("30-jours", "2027-01-30")).toMatchObject({
      from: "2027-01-01",
      to: "2027-01-30",
      previous: { from: "2026-12-02", to: "2026-12-31" },
    });
  });
});

describe("saisies de l'espace salon", () => {
  it.each([
    ["32", 3200],
    ["32,50", 3250],
    ["32.5", 3250],
    [" 0 ", 0],
    ["19,99", 1999],
  ])("lit le prix « %s »", (text, cents) => {
    expect(priceInEuros.parse(text)).toBe(cents);
  });
  it.each(["", "-3", "32,505", "trente", "1e3"])("refuse le prix « %s »", (text) => {
    expect(priceInEuros.safeParse(text).success).toBe(false);
  });

  it("signale au bon jour une plage à l'envers ou qui en recouvre une autre", () => {
    const range = (weekday: number, start: string, end: string) => ({
      weekday,
      startMinute: clock(start),
      endMinute: clock(end),
    });
    const parsed = weeklyRanges.safeParse([
      range(2, "9", "12"),
      range(2, "12", "18"),
      range(3, "14", "13"),
      range(4, "9", "13"),
      range(4, "12:45", "18"),
    ]);
    expect(Object.keys(fieldErrors(parsed.error!))).toEqual(["jour-3", "jour-4"]);
  });

  it("traduit une période en instants, journées entières comprises", () => {
    const days = { from: "2027-03-27", to: "2027-03-28", start: null, end: null };
    // Le 28 mars 2027 n'a que 23 heures.
    expect(period.parse(days)).toEqual({
      startsAt: at("2027-03-27", "0"),
      endsAt: at("2027-03-29", "0"),
    });
    expect(period.safeParse({ ...days, to: "2027-03-20" }).success).toBe(false);
  });

  it("écrit le premier du mois et les identifiants d'adresse", () => {
    expect(formatLocalDate("2027-01-01")).toBe("vendredi 1er janvier");
    expect(formatLocalDate("2027-01-11")).toBe("lundi 11 janvier");
    expect(formatLocalDateShort("2027-04-01")).toBe("jeu. 1er avr.");
    expect(slugify("Coupe & cœur d’été")).toBe("coupe-coeur-d-ete");
  });
});

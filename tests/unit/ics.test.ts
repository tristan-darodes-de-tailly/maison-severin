import { describe, expect, it } from "vitest";
import { foldLine, renderCalendarFile, type CalendarEvent } from "@/server/booking/ics";
import { at } from "../support/planning";

const event = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: "5f0c",
  startsAt: at("2027-01-12", "14:30"),
  endsAt: at("2027-01-12", "15:15"),
  sequence: 0,
  updatedAt: new Date("2027-01-09T09:00:00Z"),
  isCancelled: false,
  summary: "Coupe, chez Maison Séverin",
  location: "Lyon 1er",
  description: "Avec Malo.\nRéférence MS-7K4D2Q",
  url: "https://exemple.test/rendez-vous/jeton",
  ...overrides,
});

/** Lignes recollées, comme les lit un agenda. */
const read = (file: string) => file.replace(/\r\n /g, "").split("\r\n");

/** Heure UTC obtenue en appliquant les règles du fuseau écrites dans le fichier. */
function startInUtc(file: string): string {
  const [, stamp] = /DTSTART;TZID=Europe\/Paris:(\d{8}T\d{6})/.exec(file)!;
  const wall = Date.UTC(+stamp.slice(0, 4), +stamp.slice(4, 6) - 1, +stamp.slice(6, 8), +stamp.slice(9, 11), +stamp.slice(11, 13));
  const lastSunday = (month: number) => {
    const end = new Date(Date.UTC(+stamp.slice(0, 4), month + 1, 0));
    return end.getTime() - end.getUTCDay() * 86_400_000;
  };
  const isSummer = wall >= lastSunday(2) + 2 * 3_600_000 && wall < lastSunday(9) + 3 * 3_600_000;
  return new Date(wall - (isSummer ? 2 : 1) * 3_600_000).toISOString();
}

describe("fichier d'agenda", () => {
  it.each([
    ["en hiver", "2027-01-12", "20270112T143000", "2027-01-12T13:30:00.000Z"],
    ["en été", "2027-07-06", "20270706T143000", "2027-07-06T12:30:00.000Z"],
    ["la veille du passage à l'heure d'été", "2027-03-27", "20270327T143000", "2027-03-27T13:30:00.000Z"],
    ["le mardi suivant", "2027-03-30", "20270330T143000", "2027-03-30T12:30:00.000Z"],
    ["après le retour à l'heure d'hiver", "2027-11-02", "20271102T143000", "2027-11-02T13:30:00.000Z"],
  ])("garde l'heure du salon %s", (_, date, stamp, utc) => {
    const file = renderCalendarFile(event({ startsAt: at(date, "14:30"), endsAt: at(date, "15:15") }));
    expect(read(file)).toContain(`DTSTART;TZID=Europe/Paris:${stamp}`);
    expect(startInUtc(file)).toBe(utc);
    expect(at(date, "14:30").toISOString()).toBe(utc);
  });

  it("échappe le texte et sépare les lignes par CRLF", () => {
    const file = renderCalendarFile(event());
    expect(read(file)).toContain("SUMMARY:Coupe\\, chez Maison Séverin");
    expect(read(file)).toContain("DESCRIPTION:Avec Malo.\\nRéférence MS-7K4D2Q");
    expect(file.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("ne dépasse jamais 75 octets par ligne, accents compris", () => {
    const line = `DESCRIPTION:${"é€ç".repeat(60)}`;
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });

  it("signale une annulation avec un numéro de version", () => {
    const lines = read(renderCalendarFile(event({ isCancelled: true, sequence: 3 })));
    expect(lines).toContain("STATUS:CANCELLED");
    expect(lines).toContain("SEQUENCE:3");
  });
});

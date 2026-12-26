/**
 * Fichier d'agenda d'un rendez-vous, au format iCalendar (RFC 5545). L'heure est
 * écrite à l'horloge du salon, avec la définition du fuseau : l'agenda du client
 * l'affiche juste, en hiver comme en été, d'où qu'il l'ouvre.
 */
import { SALON_TIME_ZONE, toLocal } from "@/lib/time";

export interface CalendarEvent {
  id: string;
  startsAt: Date;
  endsAt: Date;
  /** Augmente à chaque modification, pour que l'agenda remplace l'ancienne version. */
  sequence: number;
  updatedAt: Date;
  isCancelled: boolean;
  summary: string;
  location: string;
  description: string;
  url: string;
}

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** « 20270112T143000 », heure du salon. */
function localStamp(instant: Date): string {
  const { date, minutes } = toLocal(instant);
  return `${date.replaceAll("-", "")}T${pad(Math.floor(minutes / 60))}${pad(minutes % 60)}00`;
}

/** « 20270112T133000Z » */
const utcStamp = (instant: Date) => instant.toISOString().replace(/[-:]|\.\d{3}/g, "");

const escapeText = (text: string) =>
  text.replace(/[\\;,]/g, (character) => `\\${character}`).replace(/\r?\n/g, "\\n");

/** Coupe une ligne à 75 octets sans couper un caractère accentué. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts = [""];
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 75) {
      parts.push("");
      // L'espace qui marque la suite compte dans la longueur.
      size = 1;
    }
    parts[parts.length - 1] += character;
    size += bytes;
  }
  return parts.join("\r\n ");
}

/** Règle européenne : dernier dimanche de mars et d'octobre, à 1 h UTC. */
const TIME_ZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${SALON_TIME_ZONE}`,
  "BEGIN:DAYLIGHT",
  "DTSTART:19810329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "DTSTART:19961027T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "END:STANDARD",
  "END:VTIMEZONE",
];

export function renderCalendarFile(event: CalendarEvent): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Maison Severin//Rendez-vous//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...TIME_ZONE,
    "BEGIN:VEVENT",
    `UID:${event.id}@maison-severin.example`,
    `SEQUENCE:${event.sequence}`,
    `DTSTAMP:${utcStamp(event.updatedAt)}`,
    `DTSTART;TZID=${SALON_TIME_ZONE}:${localStamp(event.startsAt)}`,
    `DTEND;TZID=${SALON_TIME_ZONE}:${localStamp(event.endsAt)}`,
    `STATUS:${event.isCancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${escapeText(event.summary)}`,
    `LOCATION:${escapeText(event.location)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    `URL:${event.url}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${foldLine(line)}\r\n`).join("");
}

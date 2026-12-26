import { SALON_TIME_ZONE, type LocalDate } from "./time";

/** Espace insécable : une valeur ne se sépare pas de son unité en fin de ligne. */
const NBSP = "\u00a0";

const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  trailingZeroDisplay: "stripIfInteger",
});

/** 3250 → « 32,50 € » ; 3200 → « 32 € ». */
export function formatPrice(cents: number): string {
  return euros.format(cents / 100);
}

/** 90 → « 1 h 30 » ; 45 → « 45 min ». */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}${NBSP}min`;
  return rest === 0 ? `${hours}${NBSP}h` : `${hours}${NBSP}h${NBSP}${String(rest).padStart(2, "0")}`;
}

/** 570 → « 9 h 30 » ; 540 → « 9 h ». */
export function formatMinuteOfDay(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}${NBSP}h` : `${hours}${NBSP}h${NBSP}${String(rest).padStart(2, "0")}`;
}

/** Le premier du mois se dit et s'écrit « 1er », ce qu'`Intl` ignore. */
const withOrdinal = (text: string) => text.replace(/(^|\s)1(?=\s\p{L})/u, (_, before) => `${before}1er`);

function formatter(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat("fr-FR", { timeZone: SALON_TIME_ZONE, ...options });
  return (instant: Date | string | number) => withOrdinal(format.format(new Date(instant)));
}

/** « 14:30 », à l'heure du salon. */
export const formatTime = formatter({ hour: "2-digit", minute: "2-digit" });
/** « mardi 12 janvier 2027 » */
export const formatLongDate = formatter({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
/** « mardi 12 janvier » */
export const formatDay = formatter({ weekday: "long", day: "numeric", month: "long" });
/** « 12/01/2027 » */
export const formatShortDate = formatter({ day: "2-digit", month: "2-digit", year: "numeric" });

/** Une date de calendrier n'a pas de fuseau : elle se lit et s'écrit en UTC. */
function calendarFormatter(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...options });
  return (date: LocalDate) => withOrdinal(format.format(new Date(`${date}T00:00:00Z`)));
}

/** Même rendu que `formatDay`, pour une date de calendrier sans heure. */
export const formatLocalDate = calendarFormatter({ weekday: "long", day: "numeric", month: "long" });
/** « mar. 12 janv. » */
export const formatLocalDateShort = calendarFormatter({
  weekday: "short",
  day: "numeric",
  month: "short",
});
/** « mar. » */
export const formatWeekdayShort = calendarFormatter({ weekday: "short" });
/** « janvier 2027 » */
export const formatMonth = calendarFormatter({ month: "long", year: "numeric" });

const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday - 1];
}

/** « 0465710017 » → « 04 65 71 00 17 ». Un numéro étranger est rendu tel quel. */
export function formatPhone(phone: string): string {
  return /^0\d{9}$/.test(phone) ? phone.replace(/(\d{2})(?=\d)/g, "$1 ") : phone;
}

/** « 1 annulé », « 3 annulés » : au singulier jusqu'à un. */
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count}\u00a0${count > 1 ? many : one}`;

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("fr-FR") + text.slice(1);
}

/** « Coupe & barbe » → « coupe-barbe », pour une adresse. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Identifiant d'adresse libre : « coupe », puis « coupe-2 »… */
export function freeSlug(
  name: string,
  existing: readonly { slug: string }[],
  fallback: string,
): string {
  const base = slugify(name) || fallback;
  const taken = new Set(existing.map(({ slug }) => slug));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix++;
  return `${base}-${suffix}`;
}

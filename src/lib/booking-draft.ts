/**
 * État d'une réservation en cours. Il vit dans l'adresse : le bouton retour, le
 * rechargement et le partage du lien fonctionnent sans rien enregistrer.
 *
 *   /reserver?prestation=coupe-homme,barbe&coiffeur=malo&jour=2027-01-12&heure=14:30&etape=coordonnees
 *
 * Les coordonnées de la personne n'y figurent jamais.
 */
import { isLocalDate, type LocalDate } from "./time";

export const BOOKING_PATH = "/reserver";
/** Valeur de `coiffeur` quand la personne n'a pas de préférence. */
export const ANY_STYLIST = "sans-preference";
export const MAX_SERVICES = 6;

export const BOOKING_STEPS = ["prestations", "coiffeur", "horaire", "coordonnees"] as const;
export type BookingStep = (typeof BOOKING_STEPS)[number];

export interface BookingDraft {
  step: BookingStep;
  /** Prestations choisies, dans l'ordre du choix. */
  services: string[];
  /** Coiffeur, `ANY_STYLIST`, ou `null` tant que rien n'est choisi. */
  stylist: string | null;
  date: LocalDate | null;
  /** Heure de début, en minutes depuis minuit. */
  minutes: number | null;
}

/** Qui réalise quoi : le nécessaire pour écarter une combinaison impossible. */
export interface StylistSkills {
  slug: string;
  services: readonly string[];
}

export function canPerform(stylist: StylistSkills, services: readonly string[]): boolean {
  return services.every((service) => stylist.services.includes(service));
}

export function stylistsFor<Stylist extends StylistSkills>(
  team: readonly Stylist[],
  services: readonly string[],
): Stylist[] {
  return team.filter((stylist) => canPerform(stylist, services));
}

/** 870 → « 14:30 » */
export function formatClock(minutes: number): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** « 14:30 » → 870 ; `null` si ce n'est pas une heure. */
export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Dernière étape que les choix déjà faits permettent d'atteindre. */
function furthestStep({ services, stylist, date, minutes }: Omit<BookingDraft, "step">): BookingStep {
  if (services.length === 0) return "prestations";
  if (stylist === null) return "coiffeur";
  return date === null || minutes === null ? "horaire" : "coordonnees";
}

export function isStepReachable(draft: BookingDraft, step: BookingStep): boolean {
  return BOOKING_STEPS.indexOf(step) <= BOOKING_STEPS.indexOf(furthestStep(draft));
}

/**
 * Lit l'adresse. Un lien ancien ou retouché à la main ne provoque pas d'erreur :
 * ce qui n'existe plus est ignoré et l'étape recule d'autant.
 */
export function readDraft(params: URLSearchParams, team: readonly StylistSkills[]): BookingDraft {
  const services: string[] = [];
  for (const slug of params.getAll("prestation").flatMap((value) => value.split(","))) {
    if (services.includes(slug) || services.length === MAX_SERVICES) continue;
    if (stylistsFor(team, [...services, slug]).length > 0) services.push(slug);
  }

  const wanted = params.get("coiffeur");
  const knownStylist = stylistsFor(team, services).find((stylist) => stylist.slug === wanted);
  const stylist = wanted === ANY_STYLIST ? ANY_STYLIST : (knownStylist?.slug ?? null);

  const day = params.get("jour") ?? "";
  const date = isLocalDate(day) ? day : null;
  const minutes = date ? parseClock(params.get("heure") ?? "") : null;

  const choices = { services, stylist, date, minutes };
  const asked = BOOKING_STEPS.find((step) => step === params.get("etape")) ?? "prestations";
  const furthest = furthestStep(choices);
  const isTooFar = BOOKING_STEPS.indexOf(asked) > BOOKING_STEPS.indexOf(furthest);
  return { ...choices, step: isTooFar ? furthest : asked };
}

/** Adresse d'une réservation préremplie. */
export function bookingHref(draft: Partial<BookingDraft>): string {
  const { services = [], stylist, date, minutes, step = "prestations" } = draft;
  // Écrit à la main : `URLSearchParams` rendrait illisibles virgules et deux-points.
  const query = [
    services.length > 0 && `prestation=${services.map(encodeURIComponent).join(",")}`,
    stylist && `coiffeur=${encodeURIComponent(stylist)}`,
    date && `jour=${date}`,
    date && typeof minutes === "number" && `heure=${formatClock(minutes)}`,
    step !== "prestations" && `etape=${step}`,
  ].filter(Boolean);
  return query.length > 0 ? `${BOOKING_PATH}?${query.join("&")}` : BOOKING_PATH;
}

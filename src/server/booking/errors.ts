import type { SlotRefusal } from "@/domain/booking";

export type BookingErrorCode =
  | SlotRefusal
  | "service_unavailable"
  | "already_booked"
  | "unknown_customer"
  | "not_found"
  | "not_modifiable"
  | "too_late_to_change"
  | "not_started"
  | "invalid_transition"
  | "busy";

const MESSAGES: Record<BookingErrorCode, string> = {
  unknown_stylist: "Ce coiffeur ne prend plus de rendez-vous.",
  not_qualified: "Ce coiffeur ne réalise pas toutes les prestations choisies.",
  too_soon: "Cet horaire est trop proche. Choisissez un créneau plus tard.",
  too_far: "Les réservations ne sont pas encore ouvertes pour cette date.",
  off_grid: "Cet horaire n’est pas proposé.",
  salon_closed: "Le salon est fermé à cette date.",
  outside_hours: "Le rendez-vous ne tient pas dans les horaires de travail.",
  stylist_absent: "Le coiffeur est absent à cet horaire.",
  slot_taken: "Ce créneau vient d’être pris. Choisissez un autre horaire.",
  service_unavailable: "Une des prestations choisies n’est plus proposée.",
  already_booked:
    "Vous avez déjà un rendez-vous à cette heure-là. Choisissez un autre horaire, ou appelez le salon pour venir à plusieurs.",
  unknown_customer: "Cette fiche client est introuvable.",
  not_found: "Ce rendez-vous est introuvable.",
  not_modifiable: "Ce rendez-vous ne peut plus être modifié.",
  too_late_to_change:
    "Le délai pour modifier ce rendez-vous en ligne est dépassé. Appelez le salon.",
  not_started: "Ce rendez-vous n’a pas encore commencé.",
  invalid_transition: "Ce changement de statut n’est pas possible.",
  busy: "Le salon reçoit beaucoup de demandes. Réessayez dans un instant.",
};

/** Les mêmes refus, dits à quelqu'un du salon plutôt qu'à un client. */
const SALON_MESSAGES: Partial<Record<BookingErrorCode, string>> = {
  unknown_stylist: "Ce coiffeur n’est plus actif.",
  not_qualified: "Ce coiffeur ne réalise pas toutes ces prestations.",
  too_soon: "On ne place pas de rendez-vous un jour déjà passé.",
  salon_closed: "Le salon est fermé ce jour-là.",
  outside_hours: "En dehors des horaires de travail.",
  stylist_absent: "Le coiffeur est absent à cette heure.",
  slot_taken: "Un autre rendez-vous occupe déjà cette plage.",
  service_unavailable: "Une des prestations choisies n’est plus active.",
  not_modifiable: "Ce rendez-vous est déjà pointé ou annulé : il ne se déplace plus.",
  busy: "L’agenda est très sollicité. Réessayez dans un instant.",
};

export function salonMessage(code: BookingErrorCode): string {
  return SALON_MESSAGES[code] ?? MESSAGES[code];
}

/** Refus métier attendu : le message est destiné à la personne qui réserve. */
export class BookingError extends Error {
  constructor(readonly code: BookingErrorCode) {
    super(MESSAGES[code]);
    this.name = "BookingError";
  }
}

const SLOT_REFUSALS: readonly BookingErrorCode[] = [
  "too_soon",
  "too_far",
  "off_grid",
  "salon_closed",
  "outside_hours",
  "stylist_absent",
  "slot_taken",
  "already_booked",
];

/** Vrai si choisir un autre horaire suffit pour que la demande aboutisse. */
export function isSlotRefusal(code: BookingErrorCode): boolean {
  return SLOT_REFUSALS.includes(code);
}

import type { SlotRefusal } from "@/domain/booking";

/** Rendez-vous qu'une modification de l'équipe ou des horaires mettrait en défaut. */
export interface DisplacedAppointment {
  id: string;
  reference: string;
  /** Début, en millisecondes. */
  start: number;
  customerName: string;
  phone: string | null;
  stylistName: string;
  services: string;
  reason: SlotRefusal;
}

/**
 * La modification touche des rendez-vous déjà pris. Rien n'est écrit : la
 * personne doit d'abord les voir et confirmer.
 */
export class ImpactError extends Error {
  constructor(readonly appointments: DisplacedAppointment[]) {
    super("Cette modification touche des rendez-vous déjà pris.");
    this.name = "ImpactError";
  }
}

/** Refus attendu d'un écran de gestion, message affichable tel quel. */
export class SalonError extends Error {
  constructor(
    message: string,
    /** Champ concerné, pour afficher l'erreur au bon endroit. */
    readonly field?: string,
  ) {
    super(message);
    this.name = "SalonError";
  }
}

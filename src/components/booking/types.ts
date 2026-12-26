import type { StylistPattern } from "@/db/schema";

export interface FlowService {
  slug: string;
  name: string;
  description: string;
  durationMinutes: number;
  bufferMinutes: number;
  priceCents: number;
}

export interface FlowCategory {
  slug: string;
  name: string;
  description: string;
  services: FlowService[];
}

export interface FlowStylist {
  slug: string;
  firstName: string;
  title: string;
  pattern: StylistPattern;
  /** Prestations réalisées. */
  services: string[];
}

export interface FlowSalon {
  phone: string;
  slotStepMinutes: number;
  cancellationLimitMinutes: number;
}

/** Saisie de la dernière étape, gardée quand on revient en arrière. */
export interface ContactInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  note: string;
}

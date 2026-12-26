export interface PricedService {
  durationMinutes: number;
  bufferMinutes: number;
  priceCents: number;
}

export interface BookingTotals {
  /** Temps passé au fauteuil, annoncé au client. */
  durationMinutes: number;
  /** Temps occupé à l'agenda, battements compris. */
  blockedMinutes: number;
  priceCents: number;
}

/**
 * Cumule les prestations d'un rendez-vous. Les battements (nettoyage, remise
 * en ordre) sont regroupés après la dernière prestation.
 */
export function sumServices(services: readonly PricedService[]): BookingTotals {
  return services.reduce<BookingTotals>(
    (totals, service) => ({
      durationMinutes: totals.durationMinutes + service.durationMinutes,
      blockedMinutes: totals.blockedMinutes + service.durationMinutes + service.bufferMinutes,
      priceCents: totals.priceCents + service.priceCents,
    }),
    { durationMinutes: 0, blockedMinutes: 0, priceCents: 0 },
  );
}

import { and, eq, inArray } from "drizzle-orm";
import type { Executor } from "@/db";
import { services, type Service } from "@/db/schema";
import { BookingError } from "./errors";

/** Prestations actives, dans l'ordre demandé. Refuse la demande s'il en manque une. */
export async function loadActiveServices(
  database: Executor,
  serviceIds: readonly string[],
): Promise<Service[]> {
  const rows = await database
    .select()
    .from(services)
    .where(and(inArray(services.id, [...serviceIds]), eq(services.active, true)));
  return serviceIds.map((id) => {
    const service = rows.find((row) => row.id === id);
    if (!service) throw new BookingError("service_unavailable");
    return service;
  });
}

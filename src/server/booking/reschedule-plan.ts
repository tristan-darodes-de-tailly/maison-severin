/** Demande équivalente à un rendez-vous existant, pour lui chercher un autre horaire. */
import { eq } from "drizzle-orm";
import type { Executor } from "@/db";
import { appointmentLines, type Appointment, type SalonSettings } from "@/db/schema";
import { sumServices, type BookingTotals, type SalonPlanning } from "@/domain/booking";
import type { LocalDate } from "@/lib/time";
import { loadPlanning } from "./planning";

interface ReschedulePlan {
  serviceIds: string[];
  totals: BookingTotals;
  /** Agenda sans le rendez-vous lui-même, qui peut chevaucher son ancien horaire. */
  planning: SalonPlanning;
}

export async function loadReschedulePlan(
  database: Executor,
  settings: SalonSettings,
  appointment: Pick<Appointment, "id" | "stylistId">,
  range: { from: LocalDate; to: LocalDate },
): Promise<ReschedulePlan> {
  const lines = await database
    .select()
    .from(appointmentLines)
    .where(eq(appointmentLines.appointmentId, appointment.id));
  const serviceIds = lines.map((line) => line.serviceId ?? `retired:${line.id}`);
  const planning = await loadPlanning(database, settings, {
    ...range,
    ignoreAppointmentId: appointment.id,
  });
  return {
    serviceIds,
    totals: sumServices(lines),
    planning: {
      ...planning,
      // Le coiffeur déjà prévu garde le rendez-vous même si, depuis, la
      // prestation a quitté le catalogue ou sa liste.
      stylists: planning.stylists.map((stylist) =>
        stylist.id === appointment.stylistId
          ? { ...stylist, serviceIds: [...stylist.serviceIds, ...serviceIds] }
          : stylist,
      ),
    },
  };
}

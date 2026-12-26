/** Lecture en base de tout ce que le moteur de créneaux attend. */
import { and, eq, gt, isNull, inArray, lt, ne, or } from "drizzle-orm";
import type { Executor } from "@/db";
import {
  appointments,
  openingHours,
  salonSettings,
  stylists,
  stylistServices,
  timeOff,
  workingHours,
  type SalonSettings,
} from "@/db/schema";
import type { Interval, SalonPlanning, WeeklyRange } from "@/domain/booking";
import { dayBounds, type LocalDate, type Weekday } from "@/lib/time";

export async function loadSettings(database: Executor): Promise<SalonSettings> {
  const [settings] = await database.select().from(salonSettings).limit(1);
  if (!settings) {
    throw new Error("Les réglages du salon sont absents. Lancez `npm run db:seed`.");
  }
  return settings;
}

interface PlanningQuery {
  /** Premier et dernier jour utiles, à l'heure du salon. */
  from: LocalDate;
  to: LocalDate;
  /** Rendez-vous à ignorer : celui que l'on est en train de déplacer. */
  ignoreAppointmentId?: string;
}

const toInterval = (row: { startsAt: Date; endsAt: Date }): Interval => ({
  start: row.startsAt.getTime(),
  end: row.endsAt.getTime(),
});

const toWeeklyRange = (row: {
  weekday: number;
  startMinute: number;
  endMinute: number;
}): WeeklyRange => ({
  weekday: row.weekday as Weekday,
  startMinute: row.startMinute,
  endMinute: row.endMinute,
});

export async function loadPlanning(
  database: Executor,
  settings: SalonSettings,
  { from, to, ignoreAppointmentId }: PlanningQuery,
): Promise<SalonPlanning> {
  const start = dayBounds(from, settings.timeZone).start;
  const end = dayBounds(to, settings.timeZone).end;

  const team = await database
    .select({ id: stylists.id, position: stylists.position })
    .from(stylists)
    .where(eq(stylists.active, true));
  const teamIds = team.map((stylist) => stylist.id);

  const [opening, skills, hours, absences, booked] = await Promise.all([
    database.select().from(openingHours),
    database.select().from(stylistServices).where(inArray(stylistServices.stylistId, teamIds)),
    database.select().from(workingHours).where(inArray(workingHours.stylistId, teamIds)),
    database
      .select()
      .from(timeOff)
      .where(
        and(
          lt(timeOff.startsAt, end),
          gt(timeOff.endsAt, start),
          or(isNull(timeOff.stylistId), inArray(timeOff.stylistId, teamIds)),
        ),
      ),
    database
      .select({
        stylistId: appointments.stylistId,
        startsAt: appointments.startsAt,
        endsAt: appointments.blockedUntil,
      })
      .from(appointments)
      .where(
        and(
          inArray(appointments.stylistId, teamIds),
          ne(appointments.status, "cancelled"),
          lt(appointments.startsAt, end),
          gt(appointments.blockedUntil, start),
          ignoreAppointmentId ? ne(appointments.id, ignoreAppointmentId) : undefined,
        ),
      ),
  ]);

  const forStylist = <Row extends { stylistId: string | null }>(rows: Row[], id: string) =>
    rows.filter((row) => row.stylistId === id);

  return {
    rules: {
      timeZone: settings.timeZone,
      slotStepMinutes: settings.slotStepMinutes,
      minNoticeMinutes: settings.minNoticeMinutes,
      horizonDays: settings.horizonDays,
    },
    openingHours: opening.map(toWeeklyRange),
    closures: absences.filter((absence) => absence.stylistId === null).map(toInterval),
    stylists: team.map(({ id, position }) => ({
      id,
      position,
      serviceIds: forStylist(skills, id).map((skill) => skill.serviceId),
      workingHours: forStylist(hours, id).map(toWeeklyRange),
      absences: forStylist(absences, id).map(toInterval),
      appointments: forStylist(booked, id).map(toInterval),
    })),
  };
}

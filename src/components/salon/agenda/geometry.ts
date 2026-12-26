/** Passage entre l'agenda et l'écran : fonctions pures, testées sans navigateur. */
import {
  findMisplacement,
  findRefusal,
  intersect,
  overlaps,
  presentIntervals,
  rangesOn,
  subtract,
  withKeptSkills,
  type Interval,
  type SalonPlanning,
  type SlotRefusal,
} from "@/domain/booking";
import { fromLocal, MINUTE, toLocal, type LocalDate } from "@/lib/time";
import type { AgendaAbsence, AgendaAppointment, AgendaData } from "@/server/salon/agenda";

/** Aimantation du glisser-déposer et des clics dans la grille. */
export const SNAP = 15;
export const QUARTER_HEIGHT = 24;
export const PIXELS_PER_MINUTE = QUARTER_HEIGHT / SNAP;

export interface AgendaColumn {
  key: string;
  date: LocalDate;
  stylistId: string;
}

export interface HourRange {
  startMinute: number;
  endMinute: number;
}

const DEFAULT_HOURS: HourRange = { startMinute: 9 * 60, endMinute: 19 * 60 };
const isShown = (appointment: AgendaAppointment) => appointment.status !== "cancelled";

/** Heures affichées : ouverture des jours montrés, élargie aux rendez-vous. */
export function hoursOf(data: AgendaData, dates: readonly LocalDate[]): HourRange {
  const { timeZone } = data.planning.rules;
  const intervals = dates.flatMap((date) => rangesOn(date, data.planning.openingHours, timeZone));
  const booked = data.appointments
    .filter(isShown)
    .map(({ start, blockedUntil }) => ({ start, end: blockedUntil }));
  const bounds = [...intervals, ...booked].map(({ start, end }) => {
    const first = toLocal(start, timeZone);
    const last = toLocal(end, timeZone);
    return { from: first.minutes, to: last.date === first.date ? last.minutes : 24 * 60 };
  });
  if (bounds.length === 0) return DEFAULT_HOURS;
  return {
    startMinute: Math.floor(Math.min(...bounds.map(({ from }) => from)) / 60) * 60,
    endMinute: Math.min(24 * 60, Math.ceil(Math.max(...bounds.map(({ to }) => to)) / 60) * 60),
  };
}

/** Position d'un instant dans la grille, en pixels. */
export function topOf(instant: number, hours: HourRange, timeZone?: string): number {
  return (toLocal(instant, timeZone).minutes - hours.startMinute) * PIXELS_PER_MINUTE;
}

export const heightOf = (interval: Interval) =>
  ((interval.end - interval.start) / MINUTE) * PIXELS_PER_MINUTE;

/** Heure de la grille sous un point, au quart d'heure inférieur. */
export function minutesAt(offset: number, hours: HourRange): number {
  const minutes = hours.startMinute + Math.floor(offset / QUARTER_HEIGHT) * SNAP;
  return Math.min(Math.max(minutes, hours.startMinute), hours.endMinute - SNAP);
}

/** Heure de début la plus proche pendant un déplacement. */
export function nearestStart(offset: number, hours: HourRange): number {
  const minutes = hours.startMinute + Math.round(offset / QUARTER_HEIGHT) * SNAP;
  return Math.min(Math.max(minutes, hours.startMinute), hours.endMinute - SNAP);
}

export interface Zone extends Interval {
  kind: "off" | "break" | "absence";
  label: string;
  /** Absence enregistrée, que l'on peut ouvrir pour la retirer. */
  absence?: AgendaAbsence;
}

export const ABSENCE_LABEL: Record<AgendaAbsence["kind"], string> = {
  vacation: "Congés",
  absence: "Absence",
  break: "Pause",
  closure: "Salon fermé",
};

export function absenceLabel(absence: AgendaAbsence): string {
  const label = ABSENCE_LABEL[absence.kind];
  return absence.reason && absence.reason !== label ? `${label}, ${absence.reason}` : label;
}

/** Tout ce qui n'est pas du temps de travail dans une colonne, avec sa raison. */
export function zonesOf(data: AgendaData, column: AgendaColumn, hours: HourRange): Zone[] {
  const { planning } = data;
  const { timeZone } = planning.rules;
  const day: Interval = {
    start: fromLocal(column.date, hours.startMinute, timeZone).getTime(),
    end: fromLocal(column.date, hours.endMinute, timeZone).getTime(),
  };
  const absences = data.absences
    .filter(({ stylistId }) => stylistId === null || stylistId === column.stylistId)
    .flatMap((absence) =>
      intersect([day], [absence]).map(
        (interval): Zone => ({ ...interval, kind: "absence", label: absenceLabel(absence), absence }),
      ),
    );

  const stylist = planning.stylists.find(({ id }) => id === column.stylistId);
  if (!stylist) return [{ ...day, kind: "off", label: "Ne travaille plus au salon" }, ...absences];

  const scheduled = presentIntervals(
    { ...planning, closures: [] },
    { ...stylist, absences: [] },
    column.date,
  );
  if (scheduled.length === 0) {
    // Un jour férié l'emporte sur le repos habituel : une seule raison suffit.
    if (absences.some(({ start, end }) => start <= day.start && end >= day.end)) return absences;
    const isOpen = rangesOn(column.date, planning.openingHours, timeZone).length > 0;
    return [{ ...day, kind: "off", label: isOpen ? "Repos" : "Salon fermé" }, ...absences];
  }
  const first = scheduled[0].start;
  const last = scheduled[scheduled.length - 1].end;
  const off = subtract([day], scheduled).flatMap((gap): Zone[] => {
    const isBreak = gap.start >= first && gap.end <= last;
    return subtract([gap], absences).map((interval) => ({
      ...interval,
      kind: isBreak ? "break" : "off",
      label: isBreak ? "Pause" : "",
    }));
  });
  return [...off, ...absences];
}

/** Temps réellement travaillé dans une colonne, congés et fermetures déduits. */
export function workOf(data: AgendaData, column: AgendaColumn): Interval[] {
  const stylist = data.planning.stylists.find(({ id }) => id === column.stylistId);
  return stylist ? presentIntervals(data.planning, stylist, column.date) : [];
}

export interface DayLoad {
  count: number;
  /** Part du temps de travail réservée, de 0 à 1 ; `null` sans temps de travail. */
  rate: number | null;
}

export function loadOf(data: AgendaData, column: AgendaColumn): DayLoad {
  const mine = data.appointments.filter(
    (appointment) =>
      isShown(appointment) &&
      appointment.stylistId === column.stylistId &&
      toLocal(appointment.start).date === column.date,
  );
  const length = (intervals: Interval[]) =>
    intervals.reduce((sum, { start, end }) => sum + end - start, 0);
  const work = workOf(data, column);
  const booked = intersect(work, mine.map(({ start, blockedUntil }) => ({ start, end: blockedUntil })));
  const total = length(work);
  return { count: mine.length, rate: total > 0 ? length(booked) / total : null };
}

/** Agenda avec les rendez-vous à l'écran, sauf celui que l'on déplace. */
export function occupiedPlanning(
  planning: SalonPlanning,
  appointments: readonly AgendaAppointment[],
  ignoredId?: string,
): SalonPlanning {
  const busy = appointments.filter((one) => isShown(one) && one.id !== ignoredId);
  return {
    ...planning,
    stylists: planning.stylists.map((stylist) => ({
      ...stylist,
      appointments: busy
        .filter(({ stylistId }) => stylistId === stylist.id)
        .map(({ start, blockedUntil }) => ({ start, end: blockedUntil })),
    })),
  };
}

/** Contrôle d'un déplacement avec le moteur du serveur, qui garde le dernier mot. */
export function refusalOf(
  planning: SalonPlanning,
  appointments: readonly AgendaAppointment[],
  moved: AgendaAppointment,
  target: { stylistId: string; start: number },
  now: Date,
): SlotRefusal | null {
  const serviceIds = moved.lines.map((line) => line.serviceId);
  return findRefusal(
    withKeptSkills(occupiedPlanning(planning, appointments, moved.id), moved.stylistId, serviceIds),
    {
      serviceIds,
      blockedMinutes: Math.round((moved.blockedUntil - moved.start) / MINUTE),
      stylistId: target.stylistId,
    },
    new Date(target.start),
    now,
    "salon",
  );
}

export type AppointmentMark =
  /** Terminé sans avoir été pointé. */
  | "to_check"
  /** Ne tient plus dans les horaires, les congés ou les prestations du coiffeur. */
  | "to_replace";

export function markOf(
  data: AgendaData,
  appointment: AgendaAppointment,
  now: number,
): AppointmentMark | null {
  if (appointment.status !== "confirmed") return null;
  if (appointment.end <= now) return "to_check";
  if (appointment.start <= now) return null;
  // Une prestation supprimée ne peut plus être vérifiée.
  const serviceIds = appointment.lines
    .map((line) => line.serviceId)
    .filter((id) => !id.startsWith("retired:"));
  if (serviceIds.length === 0) return null;
  const placed = { ...appointment, serviceIds };
  return findMisplacement(data.planning, placed, new Date(now)) ? "to_replace" : null;
}

/** Rendez-vous qui occupe une plage, pour nommer le conflit. */
export function conflictAt(
  appointments: readonly AgendaAppointment[],
  stylistId: string,
  wanted: Interval,
  ignoredId?: string,
): AgendaAppointment | null {
  return (
    appointments.find(
      (one) =>
        isShown(one) &&
        one.id !== ignoredId &&
        one.stylistId === stylistId &&
        overlaps(wanted, { start: one.start, end: one.blockedUntil }),
    ) ?? null
  );
}

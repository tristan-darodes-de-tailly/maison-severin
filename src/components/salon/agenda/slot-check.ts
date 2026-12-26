/** Contrôle en direct d'une heure saisie, avec le moteur de créneaux. */
import {
  eligibleStylists,
  findRefusal,
  leastBusyStylist,
  overlaps,
  rangesOn,
  withKeptSkills,
  type SalonPlanning,
} from "@/domain/booking";
import { formatTime } from "@/lib/format";
import { fromLocal, MINUTE, toLocal, type LocalDate } from "@/lib/time";
import { salonMessage } from "@/server/booking/errors";
import { SNAP } from "./geometry";

export interface SlotDemand {
  serviceIds: string[];
  /** Temps occupé, battement compris. Zéro tant que rien n'est choisi. */
  blockedMinutes: number;
  /** Rendez-vous déplacé : son coiffeur actuel le garde quoi qu'il arrive. */
  keptBy?: string;
}

export interface SlotChoice {
  date: LocalDate;
  /** `null` : le premier disponible. */
  stylistId: string | null;
  minutes: number | null;
}

export type SlotVerdict =
  | { kind: "free"; stylistId: string }
  | { kind: "refused"; message: string };

/** La place convient-elle, et à qui irait-elle ? */
export function judgeSlot(
  planning: SalonPlanning,
  demand: SlotDemand,
  choice: SlotChoice & { minutes: number },
  now: Date,
): SlotVerdict {
  const rules = demand.keptBy
    ? withKeptSkills(planning, demand.keptBy, demand.serviceIds)
    : planning;
  const start = fromLocal(choice.date, choice.minutes, planning.rules.timeZone);
  const request = { serviceIds: demand.serviceIds, blockedMinutes: demand.blockedMinutes };

  if (choice.stylistId === null) {
    const candidates = eligibleStylists(rules, { ...request, stylistId: null });
    if (candidates.length === 0) {
      return { kind: "refused", message: "Aucun coiffeur ne réalise toutes ces prestations." };
    }
    const free = candidates.filter(
      ({ id }) => !findRefusal(rules, { ...request, stylistId: id }, start, now, "salon"),
    );
    const chosen = leastBusyStylist(rules, free.map(({ id }) => id), choice.date);
    return chosen
      ? { kind: "free", stylistId: chosen }
      : { kind: "refused", message: "Personne n’est libre à cette heure." };
  }

  const code = findRefusal(rules, { ...request, stylistId: choice.stylistId }, start, now, "salon");
  if (!code) return { kind: "free", stylistId: choice.stylistId };
  if (code !== "slot_taken") return { kind: "refused", message: salonMessage(code) };
  const wanted = {
    start: start.getTime(),
    end: start.getTime() + demand.blockedMinutes * MINUTE,
  };
  const busy = rules.stylists
    .find(({ id }) => id === choice.stylistId)
    ?.appointments.find((appointment) => overlaps(appointment, wanted));
  return {
    kind: "refused",
    message: busy
      ? `Un rendez-vous occupe déjà ${formatTime(busy.start)} – ${formatTime(busy.end)}.`
      : salonMessage(code),
  };
}

/** Quarts d'heure à proposer pour une date : l'ouverture du salon, sinon 8 h – 20 h. */
export function quartersOf(planning: SalonPlanning | null, date: LocalDate): number[] {
  const opening = planning ? rangesOn(date, planning.openingHours, planning.rules.timeZone) : [];
  const first = opening[0] ? toLocal(opening[0].start).minutes : 8 * 60;
  const last = opening.length > 0 ? toLocal(opening[opening.length - 1].end).minutes : 20 * 60;
  return Array.from({ length: Math.max(1, (last - first) / SNAP) }, (_, index) => first + index * SNAP);
}

/** Heures libres les plus proches de celle voulue, dans l'ordre de la journée. */
export function nearestFree(
  free: readonly number[],
  wanted: number | null,
  count: number,
): number[] {
  if (wanted === null) return free.slice(0, count);
  return free
    .toSorted((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b)
    .slice(0, count)
    .sort((a, b) => a - b);
}

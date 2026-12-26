/**
 * État de l'agenda, porté par l'adresse :
 *
 *   /salon/agenda?jour=2027-01-12&vue=semaine&coiffeur=malo
 *
 * `rdv` ouvre un rendez-vous et `client` commence la saisie d'un nouveau pour
 * cette personne ; tous deux s'effacent dès qu'on navigue.
 */
import { addDays, isLocalDate, weekdayOf, type LocalDate } from "./time";

export const AGENDA_PATH = "/salon/agenda";

export interface AgendaView {
  /** `null` : le jour d'ouverture par défaut. */
  date: LocalDate | null;
  mode: "day" | "week";
  /** Coiffeur affiché en vue semaine, et mis en avant au téléphone. */
  stylist: string | null;
}

export function readAgendaView(params: URLSearchParams): AgendaView {
  const day = params.get("jour") ?? "";
  return {
    date: isLocalDate(day) ? day : null,
    mode: params.get("vue") === "semaine" ? "week" : "day",
    stylist: params.get("coiffeur"),
  };
}

export function agendaHref(
  view: Partial<AgendaView> & { appointment?: string; customer?: string },
): string {
  const query = [
    view.date && `jour=${view.date}`,
    view.mode === "week" && "vue=semaine",
    view.stylist && `coiffeur=${encodeURIComponent(view.stylist)}`,
    view.appointment && `rdv=${view.appointment}`,
    view.customer && `client=${view.customer}`,
  ].filter(Boolean);
  return query.length > 0 ? `${AGENDA_PATH}?${query.join("&")}` : AGENDA_PATH;
}

/** Lundi de la semaine d'une date. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, 1 - weekdayOf(date));
}

/** Jours à lire pour une vue : le jour, ou la semaine du lundi au dimanche. */
export function agendaRange(
  mode: AgendaView["mode"],
  date: LocalDate,
): { from: LocalDate; to: LocalDate } {
  if (mode === "day") return { from: date, to: date };
  const monday = startOfWeek(date);
  return { from: monday, to: addDays(monday, 6) };
}

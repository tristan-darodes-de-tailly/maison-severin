import { CalendarClock, ClipboardCheck, type LucideIcon } from "lucide-react";
import type { AppointmentStatus } from "@/db/schema";
import { formatTime } from "@/lib/format";
import type { AgendaAppointment } from "@/server/salon/agenda";
import { STATUS_DISPLAY } from "../../ui/status-badge";
import type { AppointmentMark } from "./geometry";

export interface AppointmentLook {
  label: string;
  icon: LucideIcon;
  /** Corps du bloc : fond, texte et trait du haut. */
  body: string;
  /** Battement : même teinte, plus claire. */
  buffer: string;
  text: string;
}

const STATUS_LOOK: Record<AppointmentStatus, Pick<AppointmentLook, "body" | "buffer" | "text">> = {
  confirmed: {
    body: "border-confirmed bg-confirmed-wash",
    buffer: "bg-confirmed-wash hatched",
    text: "text-confirmed",
  },
  completed: {
    body: "border-completed bg-completed-wash",
    buffer: "bg-completed-wash hatched",
    text: "text-completed",
  },
  no_show: {
    body: "border-no-show bg-no-show-wash",
    buffer: "bg-no-show-wash hatched",
    text: "text-no-show",
  },
  cancelled: {
    body: "border-cancelled bg-cancelled-wash",
    buffer: "bg-cancelled-wash hatched",
    text: "text-cancelled",
  },
};

/** Un signalement passe devant le statut : c'est lui qui demande un geste. */
const MARK_LOOK: Record<AppointmentMark, AppointmentLook> = {
  to_check: {
    label: "À pointer",
    icon: ClipboardCheck,
    body: "border-confirmed bg-paper ring-1 ring-inset ring-confirmed/45",
    buffer: "bg-canvas hatched",
    text: "text-confirmed",
  },
  to_replace: {
    label: "À replacer",
    icon: CalendarClock,
    body: "border-danger bg-danger-wash ring-1 ring-inset ring-danger/45",
    buffer: "bg-danger-wash hatched",
    text: "text-danger",
  },
};

export function lookOf(status: AppointmentStatus, mark: AppointmentMark | null): AppointmentLook {
  if (mark) return MARK_LOOK[mark];
  const { label, icon } = STATUS_DISPLAY[status];
  return { label, icon, ...STATUS_LOOK[status] };
}

export const nameOf = ({ customer }: Pick<AgendaAppointment, "customer">) =>
  `${customer.firstName} ${customer.lastName}`;
export const servicesOf = ({ lines }: Pick<AgendaAppointment, "lines">) =>
  lines.map((line) => line.name).join(", ");
export const timesOf = ({ start, end }: Pick<AgendaAppointment, "start" | "end">) =>
  `${formatTime(start)}\u2009–\u2009${formatTime(end)}`;

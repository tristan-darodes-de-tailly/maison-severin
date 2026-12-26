import { CalendarCheck, CalendarX, CircleCheckBig, UserX, type LucideIcon } from "lucide-react";
import type { AppointmentStatus } from "@/db/schema";
import { cn } from "@/lib/cn";

/** Libellé, icône et couleur de chaque statut : la couleur n'est jamais seule. */
export const STATUS_DISPLAY: Record<
  AppointmentStatus,
  { label: string; icon: LucideIcon; className: string }
> = {
  confirmed: {
    label: "Confirmé",
    icon: CalendarCheck,
    className: "bg-confirmed-wash text-confirmed",
  },
  completed: {
    label: "Honoré",
    icon: CircleCheckBig,
    className: "bg-completed-wash text-completed",
  },
  no_show: { label: "Non honoré", icon: UserX, className: "bg-no-show-wash text-no-show" },
  cancelled: { label: "Annulé", icon: CalendarX, className: "bg-cancelled-wash text-cancelled" },
};

export function StatusBadge({
  status,
  className,
}: {
  status: AppointmentStatus;
  className?: string;
}) {
  const { label, icon: Icon, className: tone } = STATUS_DISPLAY[status];
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-sm font-semibold whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon aria-hidden className="size-4" />
      {label}
    </span>
  );
}

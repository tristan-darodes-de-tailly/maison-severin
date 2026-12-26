"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { formatLocalDate } from "@/lib/format";
import { fromLocal, MINUTE, toLocal, type LocalDate } from "@/lib/time";
import type { AgendaAppointment, AgendaStylist } from "@/server/salon/agenda";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { nameOf, timesOf } from "./appointment-look";
import { judgeSlot, type SlotChoice, type SlotDemand } from "./slot-check";
import { blockedMinutesOf, SlotFields } from "./slot-fields";
import type { DropRequest } from "./time-grid";
import { useDayPlanning } from "./use-day-planning";

/** « Déplacer… » : l'équivalent complet du glisser-déposer, au clavier. */
export function MovePanel({
  appointment,
  team,
  now,
  today,
  onMove,
  onClose,
}: {
  appointment: AgendaAppointment;
  team: AgendaStylist[];
  now: number;
  today: LocalDate;
  onMove: (request: DropRequest) => void;
  onClose: () => void;
}) {
  const local = toLocal(appointment.start);
  const current: SlotChoice = {
    date: local.date,
    stylistId: appointment.stylistId,
    minutes: local.minutes,
  };
  const [choice, setChoice] = useState<SlotChoice>({
    ...current,
    date: local.date < today ? today : local.date,
  });
  const day = useDayPlanning(choice.date, appointment.id);
  const demand: SlotDemand = {
    serviceIds: appointment.lines.map((line) => line.serviceId),
    blockedMinutes: blockedMinutesOf(appointment),
    keptBy: appointment.stylistId,
  };
  const { minutes } = choice;
  const verdict =
    day.planning && minutes !== null
      ? judgeSlot(day.planning, demand, { ...choice, minutes }, new Date(now))
      : null;
  const isUnchanged =
    choice.date === local.date &&
    minutes === local.minutes &&
    choice.stylistId === appointment.stylistId;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        placement="side"
        title="Déplacer le rendez-vous"
        description={`${nameOf(appointment)}, ${formatLocalDate(local.date)}, ${timesOf(appointment)}`}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Annuler</Button>
            </DialogClose>
            <Button
              disabled={isUnchanged || verdict?.kind !== "free"}
              onClick={() => {
                if (verdict?.kind !== "free" || minutes === null) return;
                const start = fromLocal(choice.date, minutes).getTime();
                onMove({ appointment, stylistId: verdict.stylistId, start });
              }}
            >
              {day.status === "loading" && <LoaderCircle aria-hidden className="animate-spin" />}
              Déplacer
            </Button>
          </>
        }
      >
        <SlotFields
          team={team}
          demand={demand}
          durationMinutes={Math.round((appointment.end - appointment.start) / MINUTE)}
          choice={choice}
          onChange={setChoice}
          day={day}
          onRetry={day.reload}
          verdict={verdict}
          now={now}
          today={today}
          current={current}
        />
        {appointment.customer.email && (
          <p className="mt-5 text-sm text-muted">
            Un courriel de déplacement sera rédigé pour {appointment.customer.firstName}.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

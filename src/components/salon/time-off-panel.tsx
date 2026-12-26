"use client";

import { useState } from "react";
import { CalendarOff, LoaderCircle, Plus, X } from "lucide-react";
import type { TimeOff } from "@/db/schema";
import { parseClock } from "@/lib/booking-draft";
import { formatDay, formatTime } from "@/lib/format";
import { dayBounds, localDateOf, type LocalDate } from "@/lib/time";
import { deleteTimeOff, submitTimeOff } from "@/server/salon/team-actions";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Dialog, DialogClose, DialogContent } from "../ui/dialog";
import { TextField } from "../ui/field";
import { SegmentedButtons } from "../ui/segmented";
import { ConfirmDialog } from "./confirm-dialog";
import { ImpactDialog } from "./impact-dialog";
import { useSalonAction } from "./use-salon-action";

const LABEL: Record<TimeOff["kind"], string> = {
  vacation: "Congés",
  absence: "Absence",
  break: "Pause",
  closure: "Fermeture",
};

/** « Du 6 janvier au 12 janvier », ou les heures si la journée n'est pas entière. */
function formatPeriod({ startsAt, endsAt }: TimeOff): string {
  const first = localDateOf(startsAt);
  // Une journée entière finit à minuit, donc le lendemain.
  const last = localDateOf(new Date(endsAt.getTime() - 1));
  const isWhole =
    +startsAt === +dayBounds(first).start && +endsAt === +dayBounds(last).end;
  if (first === last) {
    return isWhole
      ? `Le ${formatDay(startsAt)}`
      : `Le ${formatDay(startsAt)}, de ${formatTime(startsAt)} à ${formatTime(endsAt)}`;
  }
  const until = new Date(endsAt.getTime() - 1);
  return isWhole
    ? `Du ${formatDay(startsAt)} au ${formatDay(until)}`
    : `Du ${formatDay(startsAt)} à ${formatTime(startsAt)} au ${formatDay(until)} à ${formatTime(endsAt)}`;
}

/** Congés d'un coiffeur, ou fermetures du salon quand `stylist` est nul. */
export function TimeOffPanel({
  stylist,
  entries,
  today,
}: {
  stylist: { id: string; firstName: string } | null;
  entries: TimeOff[];
  today: LocalDate;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [removed, setRemoved] = useState<TimeOff | null>(null);
  const { run, isPending } = useSalonAction();
  const noun = stylist ? "absence" : "fermeture";

  return (
    <>
      {entries.length === 0 ? (
        <p className="flex items-center gap-3 rounded-md bg-canvas p-4 text-muted">
          <CalendarOff aria-hidden className="size-5 shrink-0" />
          {stylist ? "Aucun congé ni absence à venir." : "Aucune fermeture à venir."}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-4 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{formatPeriod(entry)}</p>
                <p className="text-sm text-muted">
                  {entry.reason && entry.reason !== LABEL[entry.kind]
                    ? stylist
                      ? `${LABEL[entry.kind]}, ${entry.reason}`
                      : entry.reason
                    : LABEL[entry.kind]}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Retirer : ${formatPeriod(entry)}`}
                onClick={() => setRemoved(entry)}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" className="mt-4" onClick={() => setIsAdding(true)}>
        <Plus aria-hidden />
        {stylist ? "Congé ou absence" : "Fermeture"}
      </Button>
      {isAdding && <TimeOffForm stylist={stylist} today={today} onClose={() => setIsAdding(false)} />}
      {removed && (
        <ConfirmDialog
          title={`Retirer cette ${noun} ?`}
          description={`${formatPeriod(removed)}. Ces heures redeviennent aussitôt réservables.`}
          confirmLabel="Retirer"
          isPending={isPending}
          onClose={() => setRemoved(null)}
          onConfirm={() =>
            run(() => deleteTimeOff(removed.id), {
              success: stylist ? "Absence retirée" : "Fermeture retirée",
              onSuccess: () => setRemoved(null),
            })
          }
        />
      )}
    </>
  );
}

const KINDS = { vacation: "Congés", absence: "Absence" } as const;

function TimeOffForm({
  stylist,
  today,
  onClose,
}: {
  stylist: { id: string; firstName: string } | null;
  today: LocalDate;
  onClose: () => void;
}) {
  const action = useSalonAction();
  const { run, isPending, errors } = action;
  const [kind, setKind] = useState<keyof typeof KINDS>("vacation");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [isWholeDay, setIsWholeDay] = useState(true);
  const [start, setStart] = useState("14:00");
  const [end, setEnd] = useState("18:00");
  const [reason, setReason] = useState("");

  const submit = () =>
    run(
      (acceptedIds) =>
        submitTimeOff({
          stylistId: stylist?.id ?? null,
          kind,
          period: {
            from,
            to,
            start: isWholeDay ? null : parseClock(start),
            end: isWholeDay ? null : parseClock(end),
          },
          reason,
          acceptedIds,
        }),
      { success: stylist ? "Absence enregistrée" : "Fermeture enregistrée", onSuccess: onClose },
    );

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          title={stylist ? `Congé ou absence de ${stylist.firstName}` : "Fermeture exceptionnelle"}
          description="Ces heures disparaissent aussitôt de la réservation en ligne."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="outline">Annuler</Button>
              </DialogClose>
              <Button disabled={isPending} onClick={submit}>
                {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                Enregistrer
              </Button>
            </>
          }
        >
          <div className="grid gap-4">
            {stylist && (
              <SegmentedButtons
                label="Motif"
                className="justify-self-start"
                options={(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((key) => ({
                  key,
                  label: KINDS[key],
                  current: kind === key,
                  onSelect: () => setKind(key),
                }))}
              />
            )}
            <div className="grid grid-cols-2 gap-4">
              <TextField
                label="Du"
                type="date"
                value={from}
                error={errors["period.from"]}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setFrom(value);
                  if (value > to) setTo(value);
                }}
              />
              <TextField
                label="Au"
                type="date"
                min={from}
                value={to}
                error={errors["period.to"] ?? (isWholeDay ? errors["period.end"] : undefined)}
                onChange={(event) => setTo(event.currentTarget.value)}
              />
            </div>
            <Checkbox
              label="Journée entière"
              checked={isWholeDay}
              onChange={(event) => setIsWholeDay(event.currentTarget.checked)}
            />
            {!isWholeDay && (
              <div className="grid grid-cols-2 gap-4">
                <TextField
                  label="À partir de"
                  type="time"
                  value={start}
                  onChange={(event) => setStart(event.currentTarget.value)}
                />
                <TextField
                  label="Jusqu’à"
                  type="time"
                  value={end}
                  error={errors["period.end"]}
                  onChange={(event) => setEnd(event.currentTarget.value)}
                />
              </div>
            )}
            <TextField
              label={stylist ? "Précision" : "Raison"}
              optional
              maxLength={80}
              hint={stylist ? "Visible par l’équipe seulement." : "Par exemple : inventaire, travaux."}
              value={reason}
              error={errors.reason}
              onChange={(event) => setReason(event.currentTarget.value)}
            />
          </div>
        </DialogContent>
      </Dialog>
      <ImpactDialog action={action} />
    </>
  );
}

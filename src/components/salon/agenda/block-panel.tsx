"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { formatClock, parseClock } from "@/lib/booking-draft";
import { capitalize, formatDay, formatTime } from "@/lib/format";
import { localDateOf, type LocalDate } from "@/lib/time";
import type { AgendaAbsence, AgendaStylist } from "@/server/salon/agenda";
import { blockPeriod, unblockPeriod } from "@/server/salon/agenda-actions";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { SelectField, TextField } from "../../ui/field";
import { SegmentedButtons } from "../../ui/segmented";
import { ImpactDialog } from "../impact-dialog";
import { useSalonAction } from "../use-salon-action";
import { ABSENCE_LABEL } from "./geometry";

const KINDS = { break: "Pause", absence: "Absence" } as const;

/** Bloque une plage : elle disparaît aussitôt de la réservation en ligne. */
export function BlockPanel({
  date: initialDate,
  stylists,
  stylistId: initialStylist,
  onDone,
  onClose,
}: {
  date: LocalDate;
  /** Colonnes que la personne a le droit de bloquer. */
  stylists: AgendaStylist[];
  stylistId: string | null;
  onDone: (date: LocalDate) => void;
  onClose: () => void;
}) {
  const action = useSalonAction();
  const { run, isPending, errors } = action;
  const [kind, setKind] = useState<keyof typeof KINDS>("break");
  const [stylistId, setStylistId] = useState(initialStylist ?? stylists[0]?.id ?? "");
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState(formatClock(12 * 60));
  const [end, setEnd] = useState(formatClock(13 * 60));
  const [reason, setReason] = useState("");
  const stylist = stylists.find(({ id }) => id === stylistId);

  const submit = () =>
    run(
      (acceptedIds) =>
        blockPeriod({
          stylistId,
          kind,
          period: { from: date, to: date, start: parseClock(start), end: parseClock(end) },
          reason,
          acceptedIds,
        }),
      {
        success: "Plage bloquée",
        description: `${stylist?.firstName}, de ${start} à ${end}`,
        onSuccess: () => onDone(date),
      },
    );

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          placement="side"
          title="Bloquer une plage"
          description="Personne ne pourra réserver à ces heures, ni en ligne ni au salon."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="outline">Annuler</Button>
              </DialogClose>
              <Button onClick={submit} disabled={isPending} aria-busy={isPending}>
                {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                Bloquer
              </Button>
            </>
          }
        >
          <div className="grid gap-4">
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
            {stylists.length > 1 && (
              <SelectField
                label="Coiffeur"
                value={stylistId}
                error={errors.stylistId}
                onChange={(event) => setStylistId(event.currentTarget.value)}
              >
                {stylists.map(({ id, firstName }) => (
                  <option key={id} value={id}>
                    {firstName}
                  </option>
                ))}
              </SelectField>
            )}
            <TextField
              label="Jour"
              type="date"
              value={date}
              error={errors["period.from"]}
              onChange={(event) => event.currentTarget.value && setDate(event.currentTarget.value)}
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                label="De"
                type="time"
                step={900}
                value={start}
                onChange={(event) => setStart(event.currentTarget.value)}
              />
              <TextField
                label="À"
                type="time"
                step={900}
                value={end}
                error={errors["period.end"] ?? errors.end}
                onChange={(event) => setEnd(event.currentTarget.value)}
              />
            </div>
            <TextField
              label="Précision"
              optional
              hint="Visible par l’équipe seulement."
              maxLength={80}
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

/** Plage déjà bloquée : ce que c'est, et de quoi la libérer. */
export function AbsenceDialog({
  absence,
  stylist,
  canRemove,
  onDone,
  onClose,
}: {
  absence: AgendaAbsence;
  stylist: AgendaStylist | undefined;
  canRemove: boolean;
  onDone: () => void;
  onClose: () => void;
}) {
  const { run, isPending } = useSalonAction();
  // Un congé de plusieurs jours finit à minuit : on affiche son dernier jour.
  const last = absence.end - 1;
  const isSameDay = localDateOf(absence.start) === localDateOf(last);
  const when = isSameDay
    ? `${capitalize(formatDay(absence.start))}, de ${formatTime(absence.start)} à ${formatTime(absence.end)}`
    : `Du ${formatDay(absence.start)} au ${formatDay(last)}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`${ABSENCE_LABEL[absence.kind]}, ${stylist?.firstName ?? "salon"}`}
        description={when}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Fermer</Button>
            </DialogClose>
            {canRemove && (
              <Button
                variant="danger"
                disabled={isPending}
                onClick={() =>
                  run(() => unblockPeriod(absence.id), {
                    success: "Plage libérée",
                    description: "Elle est de nouveau réservable.",
                    onSuccess: onDone,
                  })
                }
              >
                {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                Libérer la plage
              </Button>
            )}
          </>
        }
      >
        {(absence.reason || !canRemove) && (
          <div className="grid gap-2">
            {absence.reason && <p>{absence.reason}</p>}
            {!canRemove && <p className="text-muted">Seul le gérant peut retirer cette plage.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

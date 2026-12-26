"use client";

import Link from "next/link";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import type { SlotRefusal } from "@/domain/booking";
import { agendaHref } from "@/lib/agenda-link";
import { capitalize, formatDay, formatPhone, formatTime } from "@/lib/format";
import { groupBy } from "@/lib/group-by";
import { localDateOf } from "@/lib/time";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent } from "../ui/dialog";
import type { SalonActionState } from "./use-salon-action";

const REASON: Partial<Record<SlotRefusal, string>> = {
  outside_hours: "Hors horaires",
  salon_closed: "Salon fermé",
  stylist_absent: "Coiffeur absent",
  not_qualified: "Prestation retirée",
  unknown_stylist: "Coiffeur inactif",
};

/** Rendez-vous que la modification met en défaut : à voir avant de confirmer. */
export function ImpactDialog({ action }: { action: SalonActionState }) {
  const { impact, dismissImpact, isPending } = action;
  const count = impact?.displaced.length ?? 0;
  const days = [
    ...groupBy(impact?.displaced ?? [], ({ start }) => localDateOf(start)).values(),
  ];
  return (
    <Dialog open={impact !== null} onOpenChange={(open) => !open && dismissImpact()}>
      <DialogContent
        title={count > 1 ? `${count} rendez-vous touchés` : "Un rendez-vous touché"}
        description="Rien n’est encore enregistré. Si vous confirmez, ces rendez-vous restent à l’agenda, signalés « à replacer » : personne n’est prévenu à votre place."
        className="sm:w-[min(38rem,calc(100vw-3rem))]"
        footer={
          <>
            <DialogClose asChild>
              <Button variant="outline">Revenir en arrière</Button>
            </DialogClose>
            <Button variant="danger" disabled={isPending} onClick={impact?.confirm}>
              {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
              Enregistrer quand même
            </Button>
          </>
        }
      >
        <div className="grid gap-5 grid-cols-[minmax(0,1fr)]">
          {days.map((appointments) => (
            <section key={appointments[0].start}>
              <h3 className="text-sm font-semibold text-muted">
                {capitalize(formatDay(appointments[0].start))}
              </h3>
              <ul className="mt-1 divide-y divide-line border-y border-line">
                {appointments.map((appointment) => (
                  <li key={appointment.id} className="flex items-start gap-4 py-2.5">
                    <span className="w-11 shrink-0 font-semibold tabular-nums">
                      {formatTime(appointment.start)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{appointment.customerName}</p>
                      <p className="text-sm text-muted">
                        {appointment.services}, avec {appointment.stylistName}
                      </p>
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
                        <span className="font-medium text-danger">
                          {REASON[appointment.reason] ?? "À replacer"}
                        </span>
                        {appointment.phone && (
                          <a
                            href={`tel:${appointment.phone}`}
                            className="whitespace-nowrap underline decoration-line-strong underline-offset-4 tabular-nums"
                          >
                            {formatPhone(appointment.phone)}
                          </a>
                        )}
                      </p>
                    </div>
                    <Button asChild variant="ghost" size="sm" className="-mr-2">
                      <Link
                        href={agendaHref({
                          date: localDateOf(appointment.start),
                          appointment: appointment.id,
                        })}
                        target="_blank"
                      >
                        Voir
                        <ArrowUpRight aria-hidden />
                        <span className="sr-only">
                          {appointment.customerName} dans l’agenda, nouvel onglet
                        </span>
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

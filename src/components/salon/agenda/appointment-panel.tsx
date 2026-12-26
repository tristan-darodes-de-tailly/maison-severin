"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  CalendarX,
  CircleCheckBig,
  LoaderCircle,
  Mail,
  MoveRight,
  Phone,
  RotateCcw,
  UserRound,
  UserX,
} from "lucide-react";
import type { AppointmentOrigin, AppointmentStatus } from "@/db/schema";
import { cn } from "@/lib/cn";
import { capitalize, formatDay, formatDuration, formatPhone, formatPrice } from "@/lib/format";
import type { AgendaAppointment, AgendaStylist } from "@/server/salon/agenda";
import { EMAIL_LABEL } from "../../appointment/email-labels";
import { Button } from "../../ui/button";
import { Dialog, DialogClose, DialogContent } from "../../ui/dialog";
import { StatusBadge } from "../../ui/status-badge";
import { lookOf, nameOf, timesOf } from "./appointment-look";
import type { AppointmentMark } from "./geometry";

const ORIGIN: Record<AppointmentOrigin, string> = {
  online: "Pris en ligne",
  phone: "Pris au téléphone",
  walk_in: "Pris sur place",
};
type Attendance = Exclude<AppointmentStatus, "cancelled">;

/** Détail d'un rendez-vous et tout ce que l'on peut en faire. */
export function AppointmentPanel({
  appointment,
  stylist,
  mark,
  now,
  isPending,
  onAttendance,
  onMove,
  onCancel,
  onClose,
}: {
  appointment: AgendaAppointment;
  stylist: AgendaStylist | undefined;
  mark: AppointmentMark | null;
  now: number;
  isPending: boolean;
  onAttendance: (status: Attendance) => void;
  onMove: () => void;
  onCancel: () => void;
  onClose: () => void;
}) {
  const [isCancelling, setIsCancelling] = useState(false);
  const { status, customer, lines } = appointment;
  const isConfirmed = status === "confirmed";
  const hasStarted = appointment.start <= now;
  const look = lookOf(status, mark);
  const duration = lines.reduce((sum, line) => sum + line.durationMinutes, 0);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        placement="side"
        title={nameOf(appointment)}
        description={
          <span className="tabular-nums">
            {capitalize(formatDay(appointment.start))}, {timesOf(appointment)}
          </span>
        }
        footer={
          isConfirmed ? (
            <div className="grid flex-1 grid-cols-2 gap-2">
              <Button variant="outline" onClick={onMove}>
                <MoveRight aria-hidden />
                Déplacer…
              </Button>
              <Button variant="outline" onClick={() => setIsCancelling(true)}>
                <CalendarX aria-hidden />
                Annuler…
              </Button>
            </div>
          ) : undefined
        }
      >
        <div className="grid gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {mark && (
              <span
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-sm font-semibold ring-1 ring-current ring-inset",
                  look.text,
                )}
              >
                <look.icon aria-hidden className="size-4" />
                {look.label}
              </span>
            )}
            <span className="text-sm text-muted">
              avec {stylist?.firstName}
              {appointment.anyStylist && ", sans préférence"}
            </span>
          </div>

          {mark === "to_replace" && (
            <p className="-mt-2 text-sm">
              Ce rendez-vous ne correspond plus aux horaires, aux congés ou aux prestations du
              coiffeur. Déplacez-le, ou appelez le client.
            </p>
          )}

          {status !== "cancelled" && (
            <Attendance {...{ status, hasStarted, isPending, onAttendance }} />
          )}
          {status === "cancelled" && (
            <p className="text-sm text-muted">
              Annulé {appointment.cancelledBy === "client" ? "par le client" : "par le salon"}. Le
              créneau a été remis en vente.
            </p>
          )}

          <Block title="Prestations">
            <ul className="grid gap-1.5">
              {lines.map((line, index) => (
                <li key={index} className="flex items-baseline gap-3">
                  <span className="flex-1">{line.name}</span>
                  <span className="text-sm text-muted tabular-nums">
                    {formatDuration(line.durationMinutes)}
                  </span>
                  <span className="min-w-14 text-right tabular-nums">
                    {formatPrice(line.priceCents)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 flex items-baseline gap-3 border-t border-line pt-2.5 font-semibold">
              <span className="flex-1">À encaisser</span>
              <span className="text-sm font-normal text-muted tabular-nums">
                {formatDuration(duration)}
              </span>
              <span className="min-w-14 text-right tabular-nums">
                {formatPrice(appointment.totalPriceCents)}
              </span>
            </p>
          </Block>

          <Block title="Client">
            <div className="flex flex-wrap gap-2">
              {customer.phone && (
                <Button asChild size="sm" variant="outline">
                  <a href={`tel:${customer.phone}`} className="tabular-nums">
                    <Phone aria-hidden />
                    {formatPhone(customer.phone)}
                  </a>
                </Button>
              )}
              <Button asChild size="sm" variant="outline">
                <Link href={`/salon/clients/${customer.id}`} onNavigate={onClose}>
                  <UserRound aria-hidden />
                  Voir la fiche
                </Link>
              </Button>
            </div>
            {customer.notes && (
              <p className="mt-3 rounded-md bg-canvas px-3.5 py-2.5 text-sm whitespace-pre-line">
                {customer.notes}
              </p>
            )}
          </Block>

          {appointment.customerNote && (
            <Block title="Message à la réservation">
              <p>« {appointment.customerNote} »</p>
            </Block>
          )}

          <Block title="Courriels">
            {appointment.emails.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {appointment.emails.map(({ id, kind }) => (
                  <li key={id}>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/salon/courriels?message=${id}`} onNavigate={onClose}>
                        <Mail aria-hidden />
                        {EMAIL_LABEL[kind]}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                {customer.email ? "Aucun message gardé pour ce rendez-vous." : "Pas de courriel sur la fiche."}
              </p>
            )}
          </Block>

          <p className="text-sm text-muted">
            {ORIGIN[appointment.origin]}, référence{" "}
            <span className="font-medium text-soft tabular-nums">{appointment.reference}</span>
          </p>
        </div>

        <Dialog open={isCancelling} onOpenChange={setIsCancelling}>
          <DialogContent
            title="Annuler ce rendez-vous ?"
            description={
              hasStarted
                ? "Il est déjà passé : aucun courriel ne partira. C’est définitif."
                : customer.email
                  ? `Un courriel d’annulation sera rédigé pour ${customer.firstName}, et le créneau remis en vente. C’est définitif.`
                  : `Le créneau sera remis en vente. Il n’y a pas de courriel sur la fiche : prévenez ${customer.firstName} par téléphone.`
            }
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="outline">Le garder</Button>
                </DialogClose>
                <Button variant="danger" disabled={isPending} onClick={onCancel}>
                  {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
                  Annuler le rendez-vous
                </Button>
              </>
            }
          />
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Attendance({
  status,
  hasStarted,
  isPending,
  onAttendance,
}: {
  status: Attendance;
  hasStarted: boolean;
  isPending: boolean;
  onAttendance: (status: Attendance) => void;
}) {
  if (status !== "confirmed") {
    return (
      <Button
        size="sm"
        variant="ghost"
        className="-ml-3 justify-self-start"
        disabled={isPending}
        onClick={() => onAttendance("confirmed")}
      >
        <RotateCcw aria-hidden />
        Corriger le pointage
      </Button>
    );
  }
  if (!hasStarted) return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button disabled={isPending} onClick={() => onAttendance("completed")}>
        <CircleCheckBig aria-hidden />
        Honoré
      </Button>
      <Button variant="outline" disabled={isPending} onClick={() => onAttendance("no_show")}>
        <UserX aria-hidden />
        Non honoré
      </Button>
    </div>
  );
}

import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { db } from "@/db";
import { agendaHref } from "@/lib/agenda-link";
import { cn } from "@/lib/cn";
import { formatLocalDate, formatTime } from "@/lib/format";
import { getAgenda, getLandingDay, getUnchecked, getUpcoming } from "@/server/salon/agenda";
import { Button } from "../../ui/button";
import { Card, CardTitle } from "../../ui/card";
import { EmptyState } from "../../ui/empty-state";
import { lookOf, nameOf, servicesOf } from "../agenda/appointment-look";
import { absenceLabel, markOf, workOf } from "../agenda/geometry";
import { PageHeader } from "../page-header";
import { NextCard } from "./today";

/** Accueil d'un coiffeur : sa journée, sans aucun chiffre du salon. */
export async function MyDay({ firstName, stylistId }: { firstName: string; stylistId: string | null }) {
  if (!stylistId) {
    return (
      <>
        <PageHeader title={`Bonjour ${firstName}`} />
        <EmptyState title="Aucune colonne à votre nom">
          Ce compte n’est relié à aucun coiffeur de l’agenda. Demandez au gérant de le relier.
        </EmptyState>
      </>
    );
  }
  const now = new Date();
  const day = await getLandingDay(db(), now);
  const [data, upcoming, unchecked] = await Promise.all([
    getAgenda(db(), { from: day, to: day }, now),
    getUpcoming(db(), { stylistId, limit: 4 }, now),
    getUnchecked(db(), stylistId, now),
  ]);
  const mine = data.appointments.filter(
    (appointment) => appointment.stylistId === stylistId && appointment.status !== "cancelled",
  );
  const work = workOf(data, { key: "", date: day, stylistId });
  const absence = data.absences.find((one) => one.stylistId === stylistId);
  const hours = work.map(({ start, end }) => `${formatTime(start)} – ${formatTime(end)}`).join(", ");
  const isToday = day === data.today;

  return (
    <>
      <PageHeader
        title={`Bonjour ${firstName}`}
        description={
          isToday
            ? work.length > 0
              ? `Aujourd’hui, vous travaillez de ${hours.replace(/ – /g, " à ").replace(", ", " puis de ")}.`
              : `Vous ne travaillez pas aujourd’hui${absence ? ` : ${absenceLabel(absence).toLowerCase()}` : ""}.`
            : `Le salon est fermé aujourd’hui. Réouverture ${formatLocalDate(day)}.`
        }
        actions={
          <Button asChild variant="outline">
            <Link href={agendaHref({ date: day })}>Ouvrir l’agenda</Link>
          </Button>
        }
      />
      {unchecked.oldestDay && (
        <Link
          href={agendaHref({ date: unchecked.oldestDay })}
          className="mb-5 flex items-center gap-3 rounded-lg bg-vermilion-wash px-5 py-3.5 font-semibold hover:bg-vermilion/20"
        >
          <ClipboardCheck aria-hidden className="size-5 shrink-0" />
          {unchecked.count} rendez-vous à pointer
        </Link>
      )}
      <div className="grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[1fr_1.7fr]">
        <NextCard upcoming={upcoming} today={data.today} />
        <Card>
          <CardTitle>
            {isToday ? "Votre journée" : `Votre journée de ${formatLocalDate(day)}`}
            <span className="ml-2 font-normal text-muted">{mine.length} rendez-vous</span>
          </CardTitle>
          {mine.length === 0 ? (
            <p className="mt-3 text-muted">Aucun rendez-vous ce jour-là.</p>
          ) : (
            <ol className="mt-3 divide-y divide-line border-t border-line">
              {mine.map((appointment) => {
                const look = lookOf(appointment.status, markOf(data, appointment, now.getTime()));
                return (
                  <li key={appointment.id}>
                    <Link
                      href={agendaHref({ date: day, appointment: appointment.id })}
                      className="-mx-2 grid grid-cols-[3rem_1fr_auto] gap-x-3 rounded-sm px-2 py-3 hover:bg-canvas"
                    >
                      <span className="font-semibold tabular-nums">{formatTime(appointment.start)}</span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{nameOf(appointment)}</span>
                        <span className="block text-sm text-muted">{servicesOf(appointment)}</span>
                        {(appointment.customerNote || appointment.customer.notes) && (
                          <span className="mt-1 block text-sm">
                            {appointment.customerNote || appointment.customer.notes}
                          </span>
                        )}
                      </span>
                      <span className={cn("flex h-6 items-center gap-1 text-sm font-semibold", look.text)}>
                        <look.icon aria-hidden className="size-4" />
                        {look.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}

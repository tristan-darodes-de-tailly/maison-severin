import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock, Phone, RotateCcw } from "lucide-react";
import { AccountNav } from "@/components/account/account-nav";
import { SignOutButton } from "@/components/account/sign-out-button";
import { AppointmentTicket } from "@/components/appointment/appointment-ticket";
import { CancelDialog } from "@/components/appointment/cancel-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  capitalize,
  formatDay,
  formatDuration,
  formatLongDate,
  formatPhone,
  formatPrice,
  formatTime,
} from "@/lib/format";
import { getClientAppointments } from "@/server/account/appointments";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Mon compte" };

type Appointments = Awaited<ReturnType<typeof getClientAppointments>>;

export default function AccountPage() {
  return (
    <div className="container-page max-w-4xl py-8 md:py-16">
      <h1 className="font-brand text-title">Mon compte</h1>
      <AccountNav current="rendez-vous" />
      <Suspense fallback={<AccountFallback />}>
        <Account />
      </Suspense>
    </div>
  );
}

const servicesOf = (appointment: { lines: { name: string }[] }) =>
  appointment.lines.map((line) => line.name).join(", ");

async function Account() {
  const user = await requireRole("client");
  const { salon, upcoming, history } = user.customerId
    ? await getClientAppointments(user.customerId)
    : { salon: null, upcoming: [], history: [] };

  return (
    <>
      <section aria-labelledby="a-venir">
        <h2 id="a-venir" className="mb-4 text-xl font-semibold tracking-tight">
          {upcoming.length > 0 ? `À bientôt, ${user.firstName}` : `Bonjour ${user.firstName}`}
        </h2>
        {salon && upcoming.length > 0 ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {upcoming.map((appointment) => (
              <UpcomingAppointment key={appointment.id} appointment={appointment} salon={salon} />
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Aucun rendez-vous à venir"
            action={
              <Button asChild>
                <Link href="/reserver">Prendre rendez-vous</Link>
              </Button>
            }
          >
            {history.length > 0
              ? "Reprenez une visite passée ci-dessous, ou composez-en une nouvelle."
              : "Le prochain s’affichera ici, avec de quoi le déplacer ou l’annuler."}
          </EmptyState>
        )}
      </section>

      {history.length > 0 && (
        <section aria-labelledby="historique" className="mt-12">
          <h2 id="historique" className="text-xl font-semibold tracking-tight">
            Vos visites
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {history.map((appointment) => (
              <PastAppointment key={appointment.id} appointment={appointment} />
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 border-t border-line pt-6">
        <SignOutButton variant="outline" />
      </div>
    </>
  );
}

function UpcomingAppointment({
  appointment,
  salon,
}: {
  appointment: Appointments["upcoming"][number];
  salon: Appointments["salon"];
}) {
  const { startsAt, manageToken, stylist, totalPriceCents, canChange } = appointment;
  const link = `/rendez-vous/${manageToken}`;
  return (
    <li>
      <AppointmentTicket
        appointment={appointment}
        phase={canChange ? "open" : "locked"}
        headingLevel="h3"
        details={
          <>
            <p className="font-semibold">
              {servicesOf(appointment)}, avec {stylist.firstName}
            </p>
            <p>{formatPrice(totalPriceCents)}</p>
            <Link
              href={link}
              className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              Voir le détail
            </Link>
          </>
        }
      >
        {canChange ? (
          <>
            <Button asChild variant="solid" className="sm:flex-1">
              <Link href={`${link}/deplacer`}>
                <CalendarClock aria-hidden />
                Déplacer
              </Link>
            </Button>
            <CancelDialog
              token={manageToken}
              when={`${formatDay(startsAt)} à ${formatTime(startsAt)}`}
              className="bg-transparent ring-ink hover:bg-ink/10 sm:flex-1"
            />
          </>
        ) : (
          <div>
            <p className="mb-3">
              Moins de {formatDuration(salon.cancellationLimitMinutes)} avant&nbsp;: pour changer,
              appelez le salon.
            </p>
            <Button asChild variant="solid">
              <a href={`tel:${salon.phone}`}>
                <Phone aria-hidden />
                {formatPhone(salon.phone)}
              </a>
            </Button>
          </div>
        )}
      </AppointmentTicket>
    </li>
  );
}

function PastAppointment({ appointment }: { appointment: Appointments["history"][number] }) {
  const { startsAt, stylist, status, totalPriceCents, rebookHref } = appointment;
  const day = formatLongDate(startsAt);
  return (
    <li className="flex items-start justify-between gap-x-4 py-5 sm:items-center sm:gap-x-6">
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">{servicesOf(appointment)}</h3>
        <p className="text-muted">
          {capitalize(day)}, avec {stylist.firstName}, {formatPrice(totalPriceCents)}
        </p>
        {/* Une visite honorée va de soi : seuls les autres cas sont signalés. */}
        {(status === "cancelled" || status === "no_show") && (
          <StatusBadge status={status} className="mt-2" />
        )}
      </div>
      <Button
        asChild
        variant="outline"
        className="max-sm:-mt-2.5 max-sm:-mr-3 max-sm:bg-transparent max-sm:px-3 max-sm:underline max-sm:decoration-line-strong max-sm:underline-offset-4 max-sm:ring-0"
      >
        <Link href={rebookHref}>
          <RotateCcw aria-hidden className="max-sm:hidden" />
          Reprendre
          <span className="sr-only"> le même rendez-vous que le {day}</span>
        </Link>
      </Button>
    </li>
  );
}

function AccountFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement de vos rendez-vous…</span>
      <Skeleton className="mb-4 h-7 w-48" />
      <Skeleton className="h-80 rounded-xl md:max-w-1/2" />
      <Skeleton className="mt-12 h-48" />
    </div>
  );
}

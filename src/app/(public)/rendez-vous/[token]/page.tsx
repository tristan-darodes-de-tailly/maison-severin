import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CalendarClock, CalendarPlus, Phone, RotateCcw } from "lucide-react";
import { AppointmentFacts } from "@/components/appointment/appointment-facts";
import { AppointmentTicket } from "@/components/appointment/appointment-ticket";
import { CancelDialog } from "@/components/appointment/cancel-dialog";
import { OutcomeNotice } from "@/components/appointment/outcome-notice";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay, formatDuration, formatPhone, formatTime } from "@/lib/format";
import { getAppointmentByToken } from "@/server/booking/appointment-view";
import { rebookHref } from "@/server/booking/rebook";

export const metadata: Metadata = {
  title: "Mon rendez-vous",
  // L'adresse contient un secret : elle ne doit partir vers aucun autre site.
  referrer: "no-referrer",
};

const OUTCOMES: Record<string, string> = {
  deplace: "C’est déplacé. Le nouvel horaire vous est confirmé par courriel.",
  annule: "Votre rendez-vous est annulé. Vous n’avez rien à régler.",
};

export default function AppointmentPage(props: PageProps<"/rendez-vous/[token]">) {
  return (
    <div className="container-page max-w-3xl py-8 md:py-16">
      <h1 className="mb-6 font-brand text-title md:mb-8">Mon rendez-vous</h1>
      <Suspense fallback={<AppointmentFallback />}>
        <Appointment {...props} />
      </Suspense>
    </div>
  );
}

async function Appointment({ params, searchParams }: PageProps<"/rendez-vous/[token]">) {
  const [{ token }, { fait }] = await Promise.all([params, searchParams]);
  const { appointment, salon, phase } = await getAppointmentByToken(token);
  const outcome = typeof fait === "string" ? OUTCOMES[fait] : undefined;
  const when = `${formatDay(appointment.startsAt)} à ${formatTime(appointment.startsAt)}`;
  const limit = formatDuration(salon.cancellationLimitMinutes);

  return (
    <>
      {outcome && <OutcomeNotice key={fait as string}>{outcome}</OutcomeNotice>}
      <AppointmentTicket appointment={appointment} phase={phase}>
        {phase === "open" && (
          <>
            <Button asChild size="lg" variant="solid">
              <Link href={`/rendez-vous/${token}/deplacer`}>
                <CalendarClock aria-hidden />
                Déplacer
              </Link>
            </Button>
            <CancelDialog
              token={token}
              when={when}
              size="lg"
              className="bg-transparent ring-ink hover:bg-ink/10"
            />
          </>
        )}
        {phase === "locked" && (
          <Button asChild size="lg" variant="solid">
            <a href={`tel:${salon.phone}`}>
              <Phone aria-hidden />
              {formatPhone(salon.phone)}
            </a>
          </Button>
        )}
        {(phase === "past" || phase === "cancelled") && (
          <Button asChild size="lg" variant="solid">
            <Link href={await rebookHref(appointment)}>
              <RotateCcw aria-hidden />
              Reprendre le même
            </Link>
          </Button>
        )}
      </AppointmentTicket>

      {phase === "locked" && (
        <Alert className="mt-4">
          Votre rendez-vous est dans moins de {limit} : il ne se modifie plus en ligne. Appelez-nous,
          nous trouverons une solution.
        </Alert>
      )}
      {phase === "past" && <Alert className="mt-4">Ce rendez-vous est passé. À bientôt au salon.</Alert>}

      <AppointmentFacts
        appointment={appointment}
        phase={phase}
        address={`${salon.name}, ${salon.address}`}
        className="mt-6"
      />
      {(phase === "open" || phase === "locked") && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <Button asChild variant="outline">
            {/* Un fichier, pas une page : le routeur ne doit pas l'intercepter. */}
            <a href={`/rendez-vous/${token}/agenda.ics`}>
              <CalendarPlus aria-hidden />
              Ajouter à mon agenda
            </a>
          </Button>
          {phase === "open" && (
            <p className="text-sm text-muted">Modifiable en ligne jusqu’à {limit} avant.</p>
          )}
        </div>
      )}
    </>
  );
}

function AppointmentFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement du rendez-vous…</span>
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="mt-6 h-72" />
    </div>
  );
}

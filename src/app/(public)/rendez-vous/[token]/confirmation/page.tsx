import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, Mail } from "lucide-react";
import { AppointmentFacts } from "@/components/appointment/appointment-facts";
import { AppointmentTicket } from "@/components/appointment/appointment-ticket";
import { PersonalLink } from "@/components/appointment/personal-link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { env } from "@/lib/env";
import { formatDuration } from "@/lib/format";
import { getAppointmentByToken } from "@/server/booking/appointment-view";
import { manageUrl } from "@/server/mail/outbox";

export const metadata: Metadata = {
  title: "Rendez-vous confirmé",
  // L'adresse contient un secret : elle ne doit partir vers aucun autre site.
  referrer: "no-referrer",
};

export default function ConfirmationPage({ params }: PageProps<"/rendez-vous/[token]/confirmation">) {
  return (
    <div className="container-page max-w-3xl py-8 md:py-16">
      <Suspense fallback={<ConfirmationFallback />}>
        <Confirmation params={params} />
      </Suspense>
    </div>
  );
}

async function Confirmation({
  params,
}: Pick<PageProps<"/rendez-vous/[token]/confirmation">, "params">) {
  const { token } = await params;
  const { appointment, salon, phase } = await getAppointmentByToken(token);
  // Page rouverte plus tard : « c'est noté » n'aurait plus de sens.
  if (phase === "cancelled" || phase === "past") redirect(`/rendez-vous/${token}`);
  const { customer } = appointment;
  return (
    <>
      <h1 className="font-brand text-title">C’est noté, {customer.firstName}.</h1>
      <p className="mt-3 mb-6 text-lg text-soft md:mb-8">
        {appointment.stylist.firstName} vous attend.
        {customer.email && (
          <>
            {" "}
            {env().DEMO_MODE ? (
              "En démonstration, aucun courriel ne part\u00a0: le vôtre se lit plus bas."
            ) : (
              <>
                La confirmation est envoyée à <span className="break-words">{customer.email}</span>.
              </>
            )}
          </>
        )}
      </p>

      <AppointmentTicket appointment={appointment} phase={phase}>
        <Button asChild size="lg" variant="solid">
          {/* Un fichier, pas une page : le routeur ne doit pas l'intercepter. */}
          <a href={`/rendez-vous/${token}/agenda.ics`}>
            <CalendarPlus aria-hidden />
            Ajouter à mon agenda
          </a>
        </Button>
      </AppointmentTicket>

      <AppointmentFacts
        appointment={appointment}
        phase={phase}
        address={`${salon.name}, ${salon.address}`}
        className="mt-4"
      />

      <section aria-labelledby="lien-personnel" className="mt-8">
        <h2 id="lien-personnel" className="text-xl font-semibold tracking-tight">
          Un empêchement&nbsp;?
        </h2>
        <p className="mt-1 mb-4 text-muted">
          Avec votre lien personnel, déplacez ou annulez jusqu’à{" "}
          {formatDuration(salon.cancellationLimitMinutes)} avant. Il figure aussi dans le courriel.
        </p>
        <PersonalLink url={manageUrl(token)} />
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="outline">
            <Link href={`/rendez-vous/${token}`}>Gérer mon rendez-vous</Link>
          </Button>
          {env().DEMO_MODE && (
            <Button asChild variant="ghost">
              <Link href={`/rendez-vous/${token}/courriel`}>
                <Mail aria-hidden />
                Lire le courriel
              </Link>
            </Button>
          )}
        </div>
      </section>
    </>
  );
}

function ConfirmationFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement de la confirmation…</span>
      <Skeleton className="h-11 max-w-sm md:h-14" />
      <Skeleton className="mt-4 h-14" />
      <Skeleton className="mt-6 h-72 rounded-xl" />
      <Skeleton className="mt-6 h-72" />
    </div>
  );
}

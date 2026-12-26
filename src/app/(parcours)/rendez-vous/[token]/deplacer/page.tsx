import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { RescheduleForm } from "@/components/appointment/reschedule-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { capitalize, formatDay, formatTime } from "@/lib/format";
import { toLocal } from "@/lib/time";
import { getAppointmentByToken } from "@/server/booking/appointment-view";

export const metadata: Metadata = {
  title: "Déplacer mon rendez-vous",
  // L'adresse contient un secret : elle ne doit partir vers aucun autre site.
  referrer: "no-referrer",
};

export default function ReschedulePage({ params }: PageProps<"/rendez-vous/[token]/deplacer">) {
  return (
    <div className="container-page max-w-3xl pt-3 md:pt-10">
      <Suspense fallback={<RescheduleFallback />}>
        <Reschedule params={params} />
      </Suspense>
    </div>
  );
}

async function Reschedule({ params }: Pick<PageProps<"/rendez-vous/[token]/deplacer">, "params">) {
  const { token } = await params;
  const { appointment, salon, phase } = await getAppointmentByToken(token);
  if (phase !== "open") redirect(`/rendez-vous/${token}`);

  const { startsAt, stylist, anyStylist } = appointment;
  const { date, minutes } = toLocal(startsAt);
  const { phone, slotStepMinutes, cancellationLimitMinutes } = salon;
  return (
    <>
      <div className="flex min-h-11 items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="-ml-3">
          <Link href={`/rendez-vous/${token}`} aria-label="Retour au rendez-vous">
            <ArrowLeft aria-hidden className="size-6!" />
          </Link>
        </Button>
        <h1 className="font-brand text-title">Déplacer</h1>
      </div>
      <p className="mt-4 border-l-[3px] border-line-strong pl-4">
        <span className="block text-sm text-muted">Prévu pour l’instant</span>
        <span className="font-semibold">
          {capitalize(formatDay(startsAt))} à {formatTime(startsAt)}, avec {stylist.firstName}
        </span>
      </p>
      <RescheduleForm
        // Après un déplacement, la page gardée en mémoire repart de zéro.
        key={startsAt.getTime()}
        token={token}
        salon={{ phone, slotStepMinutes, cancellationLimitMinutes }}
        current={{ date, minutes }}
        stylist={stylist.active ? { slug: stylist.slug, firstName: stylist.firstName } : null}
        anyStylist={anyStylist}
      />
    </>
  );
}

function RescheduleFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement…</span>
      <Skeleton className="h-11 w-48" />
      <Skeleton className="mt-4 h-12 max-w-sm" />
      <Skeleton className="mt-6 h-96" />
    </div>
  );
}

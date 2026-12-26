import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { db } from "@/db";
import { capitalize, formatDuration, formatLongDate, formatPrice, formatTime } from "@/lib/format";
import { MINUTE } from "@/lib/time";
import { findByManageToken } from "@/server/booking/service";

export const metadata: Metadata = {
  title: "Mon rendez-vous",
  // L'adresse contient un secret : elle ne doit partir vers aucun autre site.
  referrer: "no-referrer",
};

export default function AppointmentPage({ params }: PageProps<"/rendez-vous/[token]">) {
  return (
    <div className="container-page max-w-3xl py-10 md:py-16">
      <h1 className="mb-8 font-brand text-title">Mon rendez-vous</h1>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Summary params={params} />
      </Suspense>
    </div>
  );
}

async function Summary({ params }: Pick<PageProps<"/rendez-vous/[token]">, "params">) {
  const appointment = await findByManageToken(db(), (await params).token);
  if (!appointment) notFound();
  const { startsAt, endsAt, stylist, lines, reference, status, totalPriceCents } = appointment;
  const details = [
    ["Avec", stylist.firstName],
    ["Prestations", lines.map((line) => line.name).join(", ")],
    ["Durée", formatDuration((endsAt.getTime() - startsAt.getTime()) / MINUTE)],
    ["Prix", formatPrice(totalPriceCents)],
    ["Référence", reference],
  ];
  return (
    <Card className="sm:p-8">
      <StatusBadge status={status} />
      <p className="mt-4 text-2xl font-semibold tracking-tight">
        {capitalize(formatLongDate(startsAt))} à {formatTime(startsAt)}
      </p>
      <dl className="mt-6 border-t border-line">
        {details.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 border-b border-line py-3">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

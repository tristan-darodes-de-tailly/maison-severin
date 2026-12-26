import type { Metadata } from "next";
import { Suspense } from "react";
import {
  PeriodFallback,
  TodayFallback,
} from "@/components/salon/dashboard/dashboard-fallback";
import { MyDay } from "@/components/salon/dashboard/my-day";
import { PeriodSection } from "@/components/salon/dashboard/period-section";
import { TodaySection } from "@/components/salon/dashboard/today";
import { WeeklyChart } from "@/components/salon/dashboard/weekly-chart";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { capitalize, formatLongDate } from "@/lib/format";
import { requireOwner, requireStaff } from "@/server/auth/session";
import { getWeeklyActivity } from "@/server/salon/stats";

export const metadata: Metadata = { title: "Activité" };

export default function ActivityPage(props: PageProps<"/salon">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Activity {...props} />
    </Suspense>
  );
}

/** Le gérant voit les chiffres du salon ; un coiffeur, sa seule journée. */
async function Activity({ searchParams }: PageProps<"/salon">) {
  const user = await requireStaff();
  if (user.role !== "owner") {
    return <MyDay firstName={user.firstName} stylistId={user.stylistId} />;
  }
  return (
    <>
      <PageHeader title="Activité" description={capitalize(formatLongDate(new Date()))} />
      <div className="grid gap-9 grid-cols-[minmax(0,1fr)]">
        <Suspense fallback={<TodayFallback />}>
          <div>
            <TodaySection />
          </div>
        </Suspense>
        <Suspense fallback={<PeriodFallback />}>
          <PeriodSection searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-96 rounded-lg" />}>
          <WeeklyActivity />
        </Suspense>
      </div>
    </>
  );
}

async function WeeklyActivity() {
  await requireOwner();
  const weeks = await getWeeklyActivity(db());
  return (
    <Card>
      <CardTitle>Rendez-vous par semaine</CardTitle>
      <p className="mt-0.5 mb-4 text-sm text-muted">
        Hors annulations. Une colonne ouvre la semaine dans l’agenda.
      </p>
      <WeeklyChart weeks={weeks} />
    </Card>
  );
}

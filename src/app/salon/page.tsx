import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOwner } from "@/server/auth/session";

export const metadata: Metadata = { title: "Activité" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Activité" description="L’essentiel de la journée et du mois." />
      <EmptyState title="Écran en préparation">Rendez-vous du jour, chiffre d’affaires, taux de remplissage et nouveaux clients.</EmptyState>
    </>
  );
}

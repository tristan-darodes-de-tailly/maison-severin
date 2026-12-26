import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOwner } from "@/server/auth/session";

export const metadata: Metadata = { title: "Réglages" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Réglages" description="Les règles de réservation du salon." />
      <EmptyState title="Écran en préparation">Heures d’ouverture, pas des créneaux, délais et limite d’annulation.</EmptyState>
    </>
  );
}

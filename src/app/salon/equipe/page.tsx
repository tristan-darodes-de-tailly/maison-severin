import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOwner } from "@/server/auth/session";

export const metadata: Metadata = { title: "Équipe" };

export default function TeamPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Team />
    </Suspense>
  );
}

async function Team() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Équipe" description="Horaires, congés et prestations de chacun." />
      <EmptyState title="Écran en préparation">Plages de travail par jour, absences et spécialités.</EmptyState>
    </>
  );
}

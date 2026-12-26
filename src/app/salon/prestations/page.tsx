import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOwner } from "@/server/auth/session";

export const metadata: Metadata = { title: "Prestations" };

export default function ServicesPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Services />
    </Suspense>
  );
}

async function Services() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Prestations" description="Le catalogue proposé à la réservation." />
      <EmptyState title="Écran en préparation">Catégories, durées, battements et prix.</EmptyState>
    </>
  );
}

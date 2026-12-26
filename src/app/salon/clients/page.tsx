import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireStaff } from "@/server/auth/session";

export const metadata: Metadata = { title: "Clients" };

export default function CustomersPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Customers />
    </Suspense>
  );
}

async function Customers() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Clients" description="Recherche, historique et notes." />
      <EmptyState title="Écran en préparation">Fiches, visites passées et total dépensé.</EmptyState>
    </>
  );
}

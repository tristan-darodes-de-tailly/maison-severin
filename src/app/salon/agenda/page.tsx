import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireStaff } from "@/server/auth/session";

export const metadata: Metadata = { title: "Agenda" };

export default function AgendaPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Agenda />
    </Suspense>
  );
}

async function Agenda() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Agenda" description="Une colonne par coiffeur, à la journée ou à la semaine." />
      <EmptyState title="Écran en préparation">Création par téléphone, déplacement, statuts et blocage d’une plage.</EmptyState>
    </>
  );
}

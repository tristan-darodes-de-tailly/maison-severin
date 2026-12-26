import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { requireStaff } from "@/server/auth/session";

export const metadata: Metadata = { title: "Courriels" };

export default function EmailsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Emails />
    </Suspense>
  );
}

async function Emails() {
  await requireStaff();
  return (
    <>
      <PageHeader title="Courriels" description="Messages rédigés par l’application. Aucun n’est réellement envoyé." />
      <EmptyState title="Écran en préparation">Confirmations, rappels, déplacements et annulations.</EmptyState>
    </>
  );
}

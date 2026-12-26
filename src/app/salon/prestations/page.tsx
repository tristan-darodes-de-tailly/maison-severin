import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogueManager } from "@/components/salon/catalogue/catalogue-manager";
import { PageFallback } from "@/components/salon/salon-shell";
import { db } from "@/db";
import { requireOwner } from "@/server/auth/session";
import { getFullCatalogue } from "@/server/salon/catalogue";
import { getStaff } from "@/server/salon/team";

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
  const [catalogue, staff] = await Promise.all([getFullCatalogue(db()), getStaff(db())]);
  return (
    <CatalogueManager
      catalogue={catalogue}
      team={staff.map(({ id, firstName, active }) => ({ id, firstName, active }))}
    />
  );
}

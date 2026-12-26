import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/salon/salon-shell";
import { TeamManager } from "@/components/salon/team/team-manager";
import { db } from "@/db";
import { localDateOf } from "@/lib/time";
import { requireOwner } from "@/server/auth/session";
import { getFullCatalogue } from "@/server/salon/catalogue";
import { getStaff } from "@/server/salon/team";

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
  const [staff, catalogue] = await Promise.all([getStaff(db()), getFullCatalogue(db())]);
  return (
    <TeamManager staff={staff} catalogue={catalogue} today={localDateOf(new Date())} />
  );
}

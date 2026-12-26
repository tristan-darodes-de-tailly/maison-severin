import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { SettingsManager } from "@/components/salon/settings/settings-manager";
import { db } from "@/db";
import { localDateOf } from "@/lib/time";
import { requireOwner } from "@/server/auth/session";
import { loadSettings } from "@/server/booking/planning";
import { getOpeningHours } from "@/server/salon/settings";
import { getClosures } from "@/server/salon/team";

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
  const [settings, openingHours, closures] = await Promise.all([
    loadSettings(db()),
    getOpeningHours(db()),
    getClosures(db()),
  ]);
  const { name, phone, email, address } = settings;
  const { slotStepMinutes, minNoticeMinutes, horizonDays, cancellationLimitMinutes } = settings;
  return (
    <>
      <PageHeader title="Réglages" description="Ce que le site affiche, et ce qu’il laisse réserver." />
      <SettingsManager
        identity={{ name, phone, email, address }}
        rules={{ slotStepMinutes, minNoticeMinutes, horizonDays, cancellationLimitMinutes }}
        openingHours={openingHours}
        closures={closures}
        today={localDateOf(new Date())}
      />
    </>
  );
}

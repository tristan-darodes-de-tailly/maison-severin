import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountNav } from "@/components/account/account-nav";
import { EmailForm, IdentityForm, PasswordForm } from "@/components/account/settings-forms";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPhone } from "@/lib/format";
import { getBookingAccount } from "@/server/account/profile";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Mes coordonnées" };

export default function SettingsPage() {
  return (
    <div className="container-page max-w-4xl py-8 md:py-16">
      <h1 className="font-brand text-title">Mon compte</h1>
      <AccountNav current="coordonnees" />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  const user = await requireRole("client");
  const account = await getBookingAccount();
  const { firstName, lastName, email } = user;
  return (
    <div>
      <IdentityForm
        account={{ firstName, lastName, phone: account?.phone ? formatPhone(account.phone) : "" }}
      />
      <EmailForm email={email} />
      <PasswordForm />
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SignOutButton } from "@/components/account/sign-out-button";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { requireRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Mon compte" };

export default function AccountPage() {
  return (
    <div className="container-page max-w-4xl py-10 md:py-16">
      <Suspense fallback={<AccountFallback />}>
        <Account />
      </Suspense>
    </div>
  );
}

async function Account() {
  const user = await requireRole("client");
  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-brand text-title">Bonjour {user.firstName}</h1>
        <SignOutButton variant="outline" />
      </div>
      <EmptyState
        title="Vos rendez-vous arrivent ici"
        action={
          <Button asChild>
            <Link href="/reserver">Prendre rendez-vous</Link>
          </Button>
        }
      >
        Vous y retrouverez vos rendez-vous à venir et vos visites passées.
      </EmptyState>
    </>
  );
}

function AccountFallback() {
  return (
    <>
      <Skeleton className="mb-8 h-14 max-w-md" />
      <Skeleton className="h-56" />
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { DemoAccess } from "@/components/account/demo-access";
import { SignInForm } from "@/components/account/sign-in-form";
import { Skeleton } from "@/components/ui/skeleton";
import { safeNextPath } from "@/lib/auth-routes";

export const metadata: Metadata = { title: "Connexion" };

export default function SignInPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <div className="container-page grid gap-x-20 gap-y-12 py-10 md:py-16 lg:grid-cols-[minmax(0,28rem)_minmax(0,28rem)] lg:justify-between">
      <div>
        <h1 className="mb-8 font-brand text-title">Se connecter</h1>
        <Suspense fallback={<Skeleton className="h-64" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
      <div className="lg:mt-2">
        <DemoAccess />
      </div>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/connexion">, "searchParams">) {
  const next = safeNextPath((await searchParams).suite);
  return (
    <>
      <SignInForm next={next} />
      <p className="mt-6 text-muted">
        Pas encore de compte&nbsp;?{" "}
        <Link
          href={next ? `/inscription?suite=${encodeURIComponent(next)}` : "/inscription"}
          className="rounded-sm font-semibold text-ink underline decoration-vermilion decoration-2 underline-offset-4 hover:decoration-ink"
        >
          Créer un compte
        </Link>
      </p>
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SignUpForm } from "@/components/account/sign-up-form";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { loginPathFor, LOGIN_PATH, safeNextPath } from "@/lib/auth-routes";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Créer un compte" };

export default function SignUpPage({ searchParams }: PageProps<"/inscription">) {
  return (
    <div className="container-page grid gap-x-20 gap-y-10 py-10 md:py-16 lg:grid-cols-[minmax(0,32rem)_minmax(0,24rem)] lg:justify-between">
      <div>
        <h1 className="mb-8 font-brand text-title">Créer un compte</h1>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
      <aside className="text-muted lg:mt-24">
        <h2 className="text-lg font-semibold text-ink">À quoi sert un compte&nbsp;?</h2>
        <p className="mt-2">
          À retrouver vos rendez-vous et à reprendre le même en un geste. Pour réserver, il n’est
          pas nécessaire.
        </p>
      </aside>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/inscription">, "searchParams">) {
  const next = safeNextPath((await searchParams).suite);
  return (
    <>
      {env().DEMO_MODE && (
        <Alert className="mb-6">
          Démonstration&nbsp;: inventez vos coordonnées. Les autres visiteurs peuvent les lire dans
          l’espace salon, et le compte disparaît à la prochaine remise à zéro.
        </Alert>
      )}
      <SignUpForm next={next} />
      <p className="mt-6 text-muted">
        Déjà un compte&nbsp;?{" "}
        <Link
          href={next ? loginPathFor(next) : LOGIN_PATH}
          className="rounded-sm font-semibold text-ink underline decoration-vermilion decoration-2 underline-offset-4 hover:decoration-ink"
        >
          Se connecter
        </Link>
      </p>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@/components/account/sign-out-button";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Accès réservé" };

export default function ForbiddenPage() {
  return (
    <div className="container-page max-w-3xl py-16 md:py-24">
      <h1 className="font-brand text-title">Cette page ne vous est pas ouverte</h1>
      <p className="mt-5 max-w-prose text-lg text-soft">
        Votre compte n’a pas le droit nécessaire. Les chiffres, l’équipe et les réglages sont
        réservés au gérant du salon.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild variant="solid">
          <Link href="/">Retour à l’accueil</Link>
        </Button>
        <SignOutButton variant="outline">Changer de compte</SignOutButton>
      </div>
    </div>
  );
}

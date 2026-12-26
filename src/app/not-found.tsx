import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <main id="contenu" className="container-page grid min-h-dvh max-w-3xl content-center gap-6 py-16">
      <Logo className="text-xl" />
      <h1 className="font-brand text-title">Cette page n’existe pas</h1>
      <p className="max-w-prose text-lg text-soft">
        Le lien est incomplet, ou le rendez-vous qu’il désigne a été supprimé.
      </p>
      <Button asChild className="justify-self-start">
        <Link href="/">Retour à l’accueil</Link>
      </Button>
    </main>
  );
}

"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div id="contenu" className="container-page grid max-w-3xl content-center gap-6 py-24">
      <h1 className="font-brand text-title">Quelque chose a coincé</h1>
      <p className="max-w-prose text-lg text-soft">
        La page n’a pas pu s’afficher. Réessayez dans un instant, rien n’a été perdu.
      </p>
      <Button onClick={reset} className="justify-self-start">
        Réessayer
      </Button>
    </div>
  );
}

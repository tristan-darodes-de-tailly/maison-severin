"use client";

import { Copy } from "lucide-react";
import { Button } from "./button";
import { useToast } from "./toast";

/** Copie un texte dans le presse-papiers et le confirme. */
export function CopyButton({ text, copied }: { text: string; copied: string }) {
  const notify = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      notify({ title: copied });
    } catch {
      notify({ tone: "error", title: "Copie impossible", description: "Sélectionnez le texte à la main." });
    }
  };
  return (
    <Button variant="outline" onClick={copy} className="px-3.5">
      <Copy aria-hidden />
      Copier
    </Button>
  );
}

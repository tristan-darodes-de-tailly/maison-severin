"use client";

import { Copy } from "lucide-react";
import { Button } from "../ui/button";
import { useToast } from "../ui/toast";

/** Lien personnel, à copier pour le garder. */
export function PersonalLink({ url }: { url: string }) {
  const notify = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      notify({ title: "Lien copié" });
    } catch {
      notify({ tone: "error", title: "Copie impossible", description: "Sélectionnez le lien à la main." });
    }
  };
  return (
    <div className="flex items-center gap-2 rounded-md bg-canvas p-1.5 pl-4">
      <p className="min-w-0 flex-1 truncate text-soft select-all">{url.replace(/^https?:\/\//, "")}</p>
      <Button variant="outline" onClick={copy} className="px-3.5">
        <Copy aria-hidden />
        Copier
      </Button>
    </div>
  );
}

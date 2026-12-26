import Link from "next/link";
import { env } from "@/lib/env";

/** Bandeau discret du mode démonstration. */
export function DemoBanner() {
  if (!env().DEMO_MODE) return null;
  return (
    <aside aria-label="Démonstration" className="bg-ink text-sm text-paper">
      <p className="container-page flex items-center justify-between gap-x-6 py-2">
        <span>
          <span className="sm:hidden">Démonstration, salon fictif.</span>
          <span className="max-sm:hidden">
            Démonstration&nbsp;: le salon, l’équipe et les clients sont fictifs.
          </span>
        </span>
        <Link
          href="/connexion"
          className="-my-2 py-2 font-semibold underline decoration-paper/40 underline-offset-4 hover:decoration-paper focus-visible:outline-paper"
        >
          Voir l’espace salon
        </Link>
      </p>
    </aside>
  );
}

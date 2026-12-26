import type { ReactNode } from "react";
import Link from "next/link";
import { env } from "@/lib/env";
import type { CurrentUser } from "@/server/auth/sessions";
import { SignOutButton } from "../account/sign-out-button";
import { CombMark, Logo } from "../brand/logo";
import { Skeleton } from "../ui/skeleton";
import { BottomNav, SideNav } from "./salon-nav";

const FRAME = "min-h-dvh bg-canvas md:grid md:grid-cols-[calc(6rem+env(safe-area-inset-left))_minmax(0,1fr)] xl:grid-cols-[15.5rem_minmax(0,1fr)]";
const SIDEBAR =
  "sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-line bg-paper py-5 pr-2.5 pl-[calc(0.625rem+env(safe-area-inset-left))] md:flex xl:px-4";

/** Cadre de l'espace salon : menu latéral, ou barre basse sur téléphone. */
export function SalonShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const userName = `${user.firstName} ${user.lastName}`.trim();
  return (
    <div className={FRAME}>
      <aside className={SIDEBAR}>
        <Link
          href="/"
          aria-label="Maison Séverin, voir le site public"
          className="mx-auto rounded-sm p-2 xl:mx-0"
        >
          <CombMark className="h-7 text-vermilion xl:hidden" />
          <Logo className="text-lg max-xl:hidden" />
        </Link>
        <SideNav role={user.role} />
        <div className="mt-auto grid gap-2">
          <div className="px-3 max-xl:hidden">
            <p className="truncate font-semibold">{userName}</p>
            <p className="text-sm text-muted">{user.role === "owner" ? "Gérant" : "Coiffeur"}</p>
          </div>
          <SignOutButton className="h-auto justify-start max-xl:flex-col max-xl:gap-1 max-xl:px-1 max-xl:py-2.5 max-xl:text-xs [&_svg]:size-5 xl:h-11 xl:gap-3 xl:px-3">
            Quitter
          </SignOutButton>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-[env(safe-area-inset-bottom)]">
        {env().DEMO_MODE && (
          <aside
            aria-label="Démonstration"
            className="bg-ink px-5 py-1.5 text-center text-sm text-paper md:pl-8 md:pr-[max(2rem,env(safe-area-inset-right))] md:text-left"
          >
            Démonstration, données fictives.
          </aside>
        )}
        <main id="contenu" className="w-full max-w-[100rem] flex-1 px-5 py-6 md:py-8 md:pl-8 md:pr-[max(2rem,env(safe-area-inset-right))]">
          {children}
        </main>
      </div>
      <BottomNav role={user.role} userName={userName} />
    </div>
  );
}

/** Même gabarit, sans contenu, pendant la lecture de la session. */
export function SalonShellFallback() {
  return (
    <div className={FRAME}>
      <div className={SIDEBAR}>
        <CombMark className="mx-auto mt-2 h-7 text-vermilion xl:mx-2" />
        <div className="grid gap-2">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-14 xl:h-11" />
          ))}
        </div>
      </div>
      <div className="px-5 pt-14 md:px-8 md:pt-16">
        <PageFallback />
      </div>
    </div>
  );
}

/** Attente générique d'un écran : titre, puis bloc de contenu. */
export function PageFallback() {
  return (
    <div role="status">
      <span className="sr-only">Chargement…</span>
      <Skeleton className="h-10 w-56" />
      <Skeleton className="mt-8 h-80" />
    </div>
  );
}

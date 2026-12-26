import Link from "next/link";
import { Phone } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { DemoBanner } from "@/components/public/demo-banner";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/format";
import { getSalon } from "@/server/salon/public-data";

/** Cadre du parcours de réservation : rien qui détourne de l'étape en cours. */
export default async function FlowLayout({ children }: LayoutProps<"/">) {
  const salon = await getSalon();
  return (
    <div className="flex min-h-dvh flex-col">
      <DemoBanner />
      <header className="md:border-b md:border-line">
        <div className="container-page flex h-14 items-center justify-between gap-4 md:h-20">
          <Link href="/" className="rounded-sm py-2 text-lg md:text-xl">
            <Logo />
          </Link>
          <Button asChild variant="ghost" className="-mr-3 px-3 tabular-nums">
            <a href={`tel:${salon.phone}`}>
              <Phone aria-hidden />
              <span className="max-sm:sr-only">{formatPhone(salon.phone)}</span>
            </a>
          </Button>
        </div>
      </header>
      <main id="contenu" className="flex-1">
        {children}
      </main>
    </div>
  );
}

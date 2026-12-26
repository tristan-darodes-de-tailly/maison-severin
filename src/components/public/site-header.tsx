import Link from "next/link";
import { UserRound } from "lucide-react";
import { Logo } from "../brand/logo";
import { Button } from "../ui/button";

const LINKS = [
  { href: "/#prestations", label: "Prestations" },
  { href: "/#equipe", label: "Équipe" },
  { href: "/#horaires", label: "Horaires" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper">
      <div className="container-page flex h-16 items-center gap-3 md:h-20 md:gap-8">
        <Link href="/" className="mr-auto rounded-sm text-lg md:text-xl">
          <Logo />
        </Link>
        <nav aria-label="Navigation principale" className="hidden md:block">
          <ul className="flex gap-1">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex h-11 items-center rounded-md px-3 font-medium text-soft hover:bg-canvas hover:text-ink"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1 md:gap-3">
          <Button asChild variant="ghost" className="w-11 px-0 md:w-auto md:px-3">
            <Link href="/compte">
              <UserRound aria-hidden />
              <span className="sr-only md:not-sr-only">Mon compte</span>
            </Link>
          </Button>
          <Button asChild variant="solid">
            <Link href="/reserver">
              <span className="sm:hidden">Réserver</span>
              <span className="max-sm:hidden">Prendre rendez-vous</span>
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

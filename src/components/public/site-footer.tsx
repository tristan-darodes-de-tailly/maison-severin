import Link from "next/link";
import { formatPhone } from "@/lib/format";
import { getSalon } from "@/server/salon/public-data";
import { Logo } from "../brand/logo";

/** Zone de 44 px au doigt, plus serrée à la souris. */
const target = "inline-flex min-h-11 items-center md:min-h-8";
const linkStyle =
  "underline decoration-line-strong underline-offset-4 hover:decoration-ink rounded-sm";

export async function SiteFooter() {
  const salon = await getSalon();
  return (
    <footer className="border-t border-line bg-canvas">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1fr_auto] md:items-end">
        <div className="grid gap-4">
          <Logo className="text-xl" />
          <address className="text-soft not-italic">
            {salon.address}
            <br />
            <a href={`tel:${salon.phone}`} className={`${linkStyle} ${target}`}>
              {formatPhone(salon.phone)}
            </a>
            <br />
            <a href={`mailto:${salon.email}`} className={`${linkStyle} ${target}`}>
              {salon.email}
            </a>
          </address>
        </div>
        <ul className="grid md:justify-items-end">
          <li>
            <Link href="/reserver" className={`${linkStyle} ${target}`}>
              Prendre rendez-vous
            </Link>
          </li>
          <li>
            <Link href="/compte" className={`${linkStyle} ${target}`}>
              Mon compte
            </Link>
          </li>
          <li>
            <Link href="/connexion" className={`${linkStyle} ${target}`}>
              Espace salon
            </Link>
          </li>
        </ul>
        <p className="max-w-prose border-t border-line pt-6 text-sm text-muted md:col-span-2 md:max-w-none">
          Application de démonstration. Maison Séverin est un salon fictif. Conception et
          développement :{" "}
          <a
            href="https://tristan-darodes-de-tailly-portfolio.vercel.app/"
            className={`${linkStyle} text-ink`}
          >
            Tristan Darodes de Tailly
          </a>
        </p>
      </div>
    </footer>
  );
}

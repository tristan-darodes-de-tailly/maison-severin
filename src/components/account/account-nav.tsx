import Link from "next/link";
import { cn } from "@/lib/cn";

const PAGES = [
  { key: "rendez-vous", href: "/compte", label: "Rendez-vous" },
  { key: "coordonnees", href: "/compte/coordonnees", label: "Coordonnées" },
] as const;

export function AccountNav({ current }: { current: (typeof PAGES)[number]["key"] }) {
  return (
    <nav aria-label="Mon compte" className="mt-5 mb-8 border-b border-line">
      <ul className="flex gap-6">
        {PAGES.map(({ key, href, label }) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={key === current ? "page" : undefined}
              className={cn(
                "-mb-px flex h-12 items-center border-b-[3px] font-medium focus-visible:-outline-offset-2",
                key === current
                  ? "border-ink"
                  : "border-transparent text-muted transition-colors hover:text-ink",
              )}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

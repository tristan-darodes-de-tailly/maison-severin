import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

const FRAME = "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-md bg-sunken p-1 [scrollbar-width:none]";
const ITEM =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-sm px-3.5 text-sm font-semibold whitespace-nowrap text-soft transition-colors hover:text-ink focus-visible:-outline-offset-2";
const CURRENT = "bg-paper text-ink shadow-raised";

interface Option {
  label: ReactNode;
  current: boolean;
  /** Nom accessible, si le libellé est abrégé. */
  name?: string;
}

/** Choix exclusif entre quelques vues, porté par l'adresse. */
export function SegmentedLinks({
  label,
  options,
  className,
  ...link
}: {
  label: string;
  options: (Option & { href: string })[];
  className?: string;
} & Pick<ComponentProps<typeof Link>, "scroll" | "replace">) {
  return (
    <nav aria-label={label} className={cn(FRAME, className)}>
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-label={option.name}
          aria-current={option.current ? "page" : undefined}
          className={cn(ITEM, option.current && CURRENT)}
          {...link}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

/** Même apparence, pour un choix gardé en mémoire. */
export function SegmentedButtons({
  label,
  options,
  className,
}: {
  label: string;
  options: (Option & { key: string; onSelect: () => void })[];
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn(FRAME, className)}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-label={option.name}
          aria-pressed={option.current}
          onClick={option.onSelect}
          className={cn(ITEM, option.current && CURRENT)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

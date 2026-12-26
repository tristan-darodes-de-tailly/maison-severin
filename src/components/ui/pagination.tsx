import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

/** Page précédente et suivante, avec la position dans la liste. */
export function Pagination({
  page,
  pageCount,
  hrefFor,
}: {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => string;
}) {
  if (pageCount <= 1) return null;
  const step = (target: number, label: string, icon: ReactNode) =>
    target < 1 || target > pageCount ? (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {icon}
      </Button>
    ) : (
      <Button asChild variant="outline" size="icon">
        <Link href={hrefFor(target)} aria-label={label}>
          {icon}
        </Link>
      </Button>
    );
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-4">
      {step(page - 1, "Page précédente", <ChevronLeft aria-hidden />)}
      <span className="text-sm text-muted tabular-nums">
        Page <strong className="font-semibold text-ink">{page}</strong> sur {pageCount}
      </span>
      {step(page + 1, "Page suivante", <ChevronRight aria-hidden />)}
    </nav>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, LoaderCircle, Search } from "lucide-react";
import type { CustomerSort } from "@/server/salon/customers";

const DELAY = 250;

/** Recherche au fil de la frappe et tri, portés par l'adresse. */
export function CustomerFilters({
  search,
  sort,
  sorts,
}: {
  search: string;
  sort: CustomerSort;
  sorts: { key: CustomerSort; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState(search);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (nextSearch: string, nextSort: CustomerSort) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    if (nextSearch.trim()) params.set("q", nextSearch.trim());
    if (nextSort !== "nom") params.set("tri", nextSort);
    startTransition(() => router.replace(`${pathname}?${params}`, { scroll: false }));
  };

  return (
    <form
      role="search"
      className="mb-4 flex flex-wrap gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        apply(text, sort);
      }}
    >
      <label className="relative min-w-0 flex-1 basis-64">
        <span className="sr-only">Chercher un client</span>
        {isPending ? (
          <LoaderCircle
            aria-hidden
            className="absolute inset-y-0 left-3.5 my-auto size-5 animate-spin text-muted"
          />
        ) : (
          <Search aria-hidden className="absolute inset-y-0 left-3.5 my-auto size-5 text-muted" />
        )}
        <input
          type="search"
          value={text}
          onChange={(event) => {
            const { value } = event.currentTarget;
            setText(value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => apply(value, sort), DELAY);
          }}
          placeholder="Nom, téléphone ou courriel"
          className="h-12 w-full rounded-md bg-paper pr-3.5 pl-11 ring-1 ring-line-strong ring-inset placeholder:text-muted hover:ring-ink focus:ring-2 focus:ring-ink focus:outline-none"
        />
      </label>
      <label className="relative max-sm:w-full">
        <span className="sr-only">Trier</span>
        <select
          value={sort}
          onChange={(event) => apply(text, event.currentTarget.value as CustomerSort)}
          className="h-12 w-full appearance-none rounded-md bg-paper pr-11 pl-3.5 ring-1 ring-line-strong ring-inset hover:ring-ink focus:ring-2 focus:ring-ink focus:outline-none"
        >
          {sorts.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 my-auto size-5 text-muted" />
      </label>
    </form>
  );
}

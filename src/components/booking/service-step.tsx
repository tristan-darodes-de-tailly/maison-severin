"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { MAX_SERVICES, stylistsFor } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { formatDuration, formatPrice } from "@/lib/format";
import { Button } from "../ui/button";
import type { FlowCategory, FlowService, FlowStylist } from "./types";

interface ServiceStepProps {
  catalogue: FlowCategory[];
  team: FlowStylist[];
  /** Coiffeur déjà choisi, par exemple depuis l'accueil. */
  stylist: FlowStylist | null;
  selected: string[];
  onChange: (services: string[]) => void;
  onClearStylist: () => void;
}

export function ServiceStep({
  catalogue,
  team,
  stylist,
  selected,
  onChange,
  onClearStylist,
}: ServiceStepProps) {
  const candidates = stylist ? [stylist] : team;
  const visible = catalogue
    .map((category) => ({
      ...category,
      services: category.services.filter(
        (service) => !stylist || stylist.services.includes(service.slug),
      ),
    }))
    .filter((category) => category.services.length > 0);

  const toggle = (slug: string) =>
    onChange(
      selected.includes(slug) ? selected.filter((other) => other !== slug) : [...selected, slug],
    );

  const isFull = selected.length >= MAX_SERVICES;
  const isBlocked = (slug: string) =>
    !selected.includes(slug) &&
    (isFull || stylistsFor(candidates, [...selected, slug]).length === 0);

  return (
    <>
      {stylist && (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-md bg-canvas py-1.5 pr-1.5 pl-4">
          <p>
            Avec <strong className="font-semibold">{stylist.firstName}</strong>
            <span className="text-muted">, {stylist.title.toLowerCase()}</span>
          </p>
          <Button variant="ghost" onClick={onClearStylist} className="px-3">
            <X aria-hidden />
            <span aria-hidden>Retirer</span>
            <span className="sr-only">Voir les prestations de toute l’équipe</span>
          </Button>
        </div>
      )}
      <CategoryShortcuts categories={visible} />
      <div className="grid gap-10 pt-2">
        {visible.map((category) => {
          // Dite une fois par catégorie, à la place de sa description : rien ne bouge.
          const hasBlocked = category.services.some(({ slug }) => isBlocked(slug));
          const noteId = `${sectionId(category.slug)}-note`;
          return (
            <section
              key={category.slug}
              id={sectionId(category.slug)}
              aria-labelledby={`${sectionId(category.slug)}-titre`}
              className="scroll-mt-20"
            >
              <h2 id={`${sectionId(category.slug)}-titre`} className="font-brand text-xl">
                {category.name}
              </h2>
              <p id={noteId} className={cn("text-sm", hasBlocked ? "font-medium" : "text-muted")}>
                {hasBlocked ? (isFull ? FULL_NOTE : SEPARATE_NOTE) : category.description}
              </p>
              <ul className="mt-3 border-t border-ink">
                {category.services.map((service) => (
                  <ServiceRow
                    key={service.slug}
                    service={service}
                    checked={selected.includes(service.slug)}
                    blockedBy={isBlocked(service.slug) ? noteId : undefined}
                    onToggle={() => toggle(service.slug)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

const FULL_NOTE = `En gris\u00a0: ${MAX_SERVICES} prestations au maximum.`;
const SEPARATE_NOTE = "En gris\u00a0: à réserver séparément.";

// L'accueil, gardé masqué dans le document, a déjà des ancres `categorie-…`.
const sectionId = (slug: string) => `choix-${slug}`;

function ServiceRow({
  service,
  checked,
  blockedBy,
  onToggle,
}: {
  service: FlowService;
  checked: boolean;
  /** Identifiant de la phrase qui explique pourquoi elle ne peut pas s'ajouter. */
  blockedBy: string | undefined;
  onToggle: () => void;
}) {
  return (
    <li className="border-b border-line">
      <label
        className={cn(
          "-mx-3 grid grid-cols-[auto_1fr_auto] items-start gap-x-3.5 rounded-md px-3 py-4 transition-colors duration-150 focus-ring-within",
          blockedBy ? "text-muted" : "cursor-pointer hover:bg-canvas",
          checked && "bg-vermilion-wash hover:bg-vermilion-wash",
        )}
      >
        <span className="relative mt-0.5 size-6">
          <input
            type="checkbox"
            checked={checked}
            disabled={blockedBy !== undefined}
            aria-describedby={blockedBy}
            onChange={onToggle}
            className={cn(
              "peer size-full cursor-[inherit] appearance-none rounded-sm bg-paper ring-1 ring-inset ring-line-strong transition-colors",
              "checked:bg-ink checked:ring-ink focus-visible:shadow-none focus-visible:outline-none disabled:bg-sunken disabled:ring-line",
            )}
          />
          <svg
            aria-hidden
            viewBox="0 0 22 22"
            className="pointer-events-none absolute inset-0 hidden fill-none stroke-paper stroke-[2.5] peer-checked:block"
          >
            <path d="m5.5 11.5 3.8 3.8 7.2-8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>
          <span className="block text-lg leading-snug font-medium text-balance">{service.name}</span>
          <span className="block text-sm text-muted">{service.description}</span>
        </span>
        <span className="text-right tabular-nums">
          <span className="block text-lg leading-snug font-semibold">
            {formatPrice(service.priceCents)}
          </span>
          <span className="block text-sm text-muted">{formatDuration(service.durationMinutes)}</span>
        </span>
      </label>
    </li>
  );
}

/** Raccourcis vers les catégories, collés en haut pendant le défilement. */
function CategoryShortcuts({ categories }: { categories: FlowCategory[] }) {
  const slugs = categories.map((category) => category.slug).join(" ");
  const [active, setActive] = useState(categories[0]?.slug);

  useEffect(() => {
    // Une catégorie est active quand elle occupe le haut de l'écran.
    const observer = new IntersectionObserver(
      (entries) => {
        const entering = entries.find((entry) => entry.isIntersecting);
        if (entering) setActive(entering.target.id.replace(sectionId(""), ""));
      },
      { rootMargin: "-80px 0px -75% 0px" },
    );
    for (const slug of slugs.split(" ")) {
      const section = document.getElementById(sectionId(slug));
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [slugs]);

  return (
    <div className="sticky top-0 z-20 -mx-5 mt-3 bg-paper lg:-mx-3">
      <ul className="flex gap-2 overflow-x-auto px-5 py-3 [scrollbar-width:none] lg:px-3">
        {categories.map(({ slug, name }) => (
          <li key={slug}>
            <button
              type="button"
              aria-current={slug === active ? "true" : undefined}
              onClick={() => document.getElementById(sectionId(slug))?.scrollIntoView()}
              className={cn(
                "h-11 rounded-md px-3.5 text-sm font-semibold whitespace-nowrap transition-colors",
                slug === active ? "bg-ink text-paper" : "bg-canvas text-soft hover:bg-sunken",
              )}
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

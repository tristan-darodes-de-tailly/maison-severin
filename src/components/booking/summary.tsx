"use client";

import type { ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import { ANY_STYLIST, formatClock, type BookingDraft } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import {
  capitalize,
  formatDuration,
  formatLocalDate,
  formatLocalDateShort,
  formatPrice,
} from "@/lib/format";
import { Dialog, DialogContent, DialogTrigger } from "../ui/dialog";
import type { FlowService, FlowStylist } from "./types";

export interface Selection {
  services: FlowService[];
  /** `null` : pas encore choisi ou sans préférence, voir `draft.stylist`. */
  stylist: FlowStylist | null;
  durationMinutes: number;
  priceCents: number;
}

function stylistLabel(draft: BookingDraft, { stylist }: Selection): string | null {
  if (draft.stylist === ANY_STYLIST) return "Sans préférence";
  return stylist?.firstName ?? null;
}

/** Contenu du récapitulatif : prestations, coiffeur, horaire et total. */
function SummaryDetails({ draft, selection }: { draft: BookingDraft; selection: Selection }) {
  const { services, durationMinutes, priceCents } = selection;
  const who = stylistLabel(draft, selection);
  const { date, minutes } = draft;
  return (
    <>
      <ul className="grid gap-2.5">
        {services.map((service) => (
          <li key={service.slug} className="flex justify-between gap-4">
            <span>
              {service.name}
              <span className="block text-sm text-muted">
                {formatDuration(service.durationMinutes)}
              </span>
            </span>
            <span className="font-medium tabular-nums">{formatPrice(service.priceCents)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid gap-2 border-t border-line pt-4">
        {who && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Coiffeur</dt>
            <dd className="text-right font-medium">{who}</dd>
          </div>
        )}
        {date && minutes !== null && (
          <>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Jour</dt>
              <dd className="text-right font-medium">{capitalize(formatLocalDate(date))}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Heure</dt>
              <dd className="text-right font-medium tabular-nums">
                {formatClock(minutes)} à {formatClock(minutes + durationMinutes)}
              </dd>
            </div>
          </>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Durée</dt>
          <dd className="font-medium">{formatDuration(durationMinutes)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-muted">Total, à régler sur place</dt>
          <dd className="text-xl font-semibold tabular-nums">{formatPrice(priceCents)}</dd>
        </div>
      </dl>
    </>
  );
}

interface SummaryProps {
  draft: BookingDraft;
  selection: Selection;
  /** Bouton de l'étape. Présent deux fois dans la page, jamais visible deux fois. */
  action: ReactNode;
}

/** Panneau latéral des grands écrans. */
export function SummaryPanel({ draft, selection, action }: SummaryProps) {
  return (
    <aside
      aria-label="Récapitulatif"
      className="sticky top-6 rounded-xl bg-canvas p-6 max-lg:hidden"
    >
      <h2 className="mb-4 text-lg font-semibold tracking-tight">Votre rendez-vous</h2>
      {selection.services.length > 0 ? (
        <SummaryDetails draft={draft} selection={selection} />
      ) : (
        <p className="text-muted">Choisissez une ou plusieurs prestations pour commencer.</p>
      )}
      <div className="mt-6 grid">{action}</div>
    </aside>
  );
}

/** Bandeau du bas sur téléphone : l'essentiel, le détail au toucher, l'action. */
export function SummaryBar({ draft, selection, action }: SummaryProps) {
  const { services, durationMinutes, priceCents } = selection;
  if (services.length === 0) return null;
  const { date, minutes } = draft;
  const context =
    date && minutes !== null
      ? `${formatLocalDateShort(date)}, ${formatClock(minutes)}`
      : services.length === 1
        ? services[0].name
        : `${services.length} prestations`;
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 animate-bar-in border-t border-line bg-paper lg:hidden",
        "pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <div className="container-page flex items-center gap-3 py-2.5">
        <Dialog>
          <DialogTrigger className="-ml-2 min-h-14 min-w-0 flex-1 rounded-md px-2 text-left hover:bg-canvas">
            <span className="flex items-center gap-1.5 text-lg leading-6 font-semibold tabular-nums">
              {formatPrice(priceCents)}
              <span className="font-normal text-muted">{formatDuration(durationMinutes)}</span>
              <ChevronUp aria-hidden className="size-4 shrink-0 text-muted max-[22.4rem]:hidden" />
              <span className="sr-only">, voir le détail</span>
            </span>
            <span className="block truncate text-sm text-muted">{context}</span>
          </DialogTrigger>
          <DialogContent title="Votre rendez-vous">
            <SummaryDetails draft={draft} selection={selection} />
          </DialogContent>
        </Dialog>
        {action}
      </div>
    </div>
  );
}

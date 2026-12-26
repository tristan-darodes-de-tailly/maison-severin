"use client";

import { useRef } from "react";
import { Ban, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, type LocalDate } from "@/lib/time";
import type { AgendaStylist } from "@/server/salon/agenda";
import { Button } from "../../ui/button";
import { SegmentedButtons } from "../../ui/segmented";
import type { DatedView } from "./use-agenda";

/** Barre d'outils de l'agenda : date, vue, coiffeur et saisie. */
export function AgendaHeader({
  view,
  today,
  title,
  summary,
  stylists,
  stylist,
  canBlock,
  onNavigate,
  onBlock,
  onCreate,
}: {
  view: DatedView;
  today: LocalDate;
  title: string;
  summary: string;
  stylists: AgendaStylist[];
  /** Coiffeur affiché en vue semaine ; `null` : toute l'équipe. */
  stylist: AgendaStylist | null;
  canBlock: boolean;
  onNavigate: (next: Partial<DatedView>) => void;
  onBlock: () => void;
  onCreate: () => void;
}) {
  const step = view.mode === "week" ? 7 : 1;
  const goToday = () => onNavigate({ date: today });
  return (
    <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3 xl:gap-x-4">
      <div className="flex items-center gap-1.5 max-md:order-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={view.mode === "week" ? "Semaine précédente" : "Jour précédent"}
          onClick={() => onNavigate({ date: addDays(view.date, -step) })}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={view.mode === "week" ? "Semaine suivante" : "Jour suivant"}
          onClick={() => onNavigate({ date: addDays(view.date, step) })}
        >
          <ChevronRight aria-hidden />
        </Button>
        <Button
          variant="outline"
          className="px-3.5 max-md:hidden"
          onClick={goToday}
          disabled={view.date === today}
        >
          Aujourd’hui
        </Button>
      </div>
      <div className="min-w-0 flex-1 max-xl:md:order-first max-xl:md:basis-full">
        <DateTitle title={title} date={view.date} onPick={(date) => onNavigate({ date })} />
        <p aria-live="polite" className="text-sm text-muted tabular-nums">
          {summary}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:order-3 max-md:basis-full md:ml-auto">
        <SegmentedButtons
          label="Vue"
          options={[
            { key: "jour", label: "Jour", current: view.mode === "day", onSelect: () => onNavigate({ mode: "day" }) },
            {
              key: "semaine",
              label: "Semaine",
              current: view.mode === "week",
              onSelect: () => onNavigate({ mode: "week" }),
            },
          ]}
        />
        <Button
          variant="outline"
          className={cn("px-3 md:hidden", view.date === today && "hidden")}
          onClick={goToday}
        >
          Aujourd’hui
        </Button>
        {canBlock && (
          <Button
            variant="outline"
            title="Bloquer une plage"
            className="max-[1400px]:size-11 max-[1400px]:px-0 max-md:ml-auto"
            onClick={onBlock}
          >
            <Ban aria-hidden />
            <span className="max-[1400px]:sr-only">Bloquer</span>
          </Button>
        )}
        <Button className="max-md:hidden" onClick={onCreate}>
          <Plus aria-hidden />
          Rendez-vous
        </Button>
      </div>
      {view.mode === "week" && (
        <div className="min-w-0 basis-full max-md:order-4">
          <SelectStylist
            stylists={stylists}
            value={stylist}
            onChange={(slug) => onNavigate({ stylist: slug })}
          />
        </div>
      )}
    </header>
  );
}

/** Le titre est aussi le sélecteur de date du système. */
function DateTitle({
  title,
  date,
  onPick,
}: {
  title: string;
  date: LocalDate;
  onPick: (date: LocalDate) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="relative w-fit">
      <h1 className="text-lg font-semibold tracking-tight md:text-2xl">{title}</h1>
      <input
        ref={input}
        type="date"
        aria-label="Aller à une date"
        title="Aller à une date"
        value={date}
        onChange={(event) => event.currentTarget.value && onPick(event.currentTarget.value)}
        onClick={() => input.current?.showPicker?.()}
        className="absolute inset-0 w-full cursor-pointer rounded-sm bg-canvas px-1 opacity-0 focus-visible:opacity-100"
      />
    </div>
  );
}

function SelectStylist({
  stylists,
  value,
  onChange,
}: {
  stylists: AgendaStylist[];
  value: AgendaStylist | null;
  onChange: (slug: string) => void;
}) {
  return (
    <SegmentedButtons
      label="Coiffeur"
      options={[
        { key: "tous", label: "Équipe", current: value === null, onSelect: () => onChange("tous") },
        ...stylists.map(({ slug, firstName }) => ({
          key: slug,
          label: firstName,
          current: value?.slug === slug,
          onSelect: () => onChange(slug),
        })),
      ]}
    />
  );
}

"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Phone, RotateCw } from "lucide-react";
import { formatClock } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import {
  capitalize,
  formatLocalDate,
  formatMonth,
  formatPhone,
  formatWeekdayShort,
} from "@/lib/format";
import { groupBy } from "@/lib/group-by";
import { HOUR, MINUTE, SALON_TIME_ZONE, toLocal, type LocalDate } from "@/lib/time";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { Skeleton } from "../ui/skeleton";
import {
  DAY_STATUS_LABEL,
  firstFree,
  splitDay,
  viewCalendar,
  type DayView,
} from "./calendar-view";
import type { FlowSalon } from "./types";
import type { CalendarState } from "./use-calendar";

interface SchedulePickerProps {
  calendar: CalendarState;
  stylist: string;
  date: LocalDate | null;
  minutes: number | null;
  salon: FlowSalon;
  onChange: (date: LocalDate, minutes: number | null) => void;
  onRetry: () => void;
  /** Proposé quand il n'y a aucun créneau, par exemple élargir à toute l'équipe. */
  alternative?: ReactNode;
}

/** Choix du jour, puis de l'heure. Sert à réserver comme à déplacer. */
export function SchedulePicker({
  calendar,
  stylist,
  date,
  minutes,
  salon,
  onChange,
  onRetry,
  alternative,
}: SchedulePickerProps) {
  if (calendar.status === "loading") return <ScheduleFallback />;

  const callSalon = (
    <Button asChild variant="outline">
      <a href={`tel:${salon.phone}`}>
        <Phone aria-hidden />
        {formatPhone(salon.phone)}
      </a>
    </Button>
  );
  if (calendar.status === "error") {
    return (
      <div role="alert">
        <EmptyState
          title="Les créneaux ne se chargent pas"
          action={
            <>
              <Button variant="solid" onClick={onRetry}>
                <RotateCw aria-hidden />
                Réessayer
              </Button>
              {callSalon}
            </>
          }
        >
          Vérifiez votre connexion. Vos choix sont gardés.
        </EmptyState>
      </div>
    );
  }

  const days = viewCalendar(calendar.calendar, stylist);
  const earliest = firstFree(days);
  if (!earliest) {
    return (
      <EmptyState
        title="Aucun créneau libre"
        action={
          <>
            {alternative}
            {callSalon}
          </>
        }
      >
        L’agenda est complet jusqu’au {formatLocalDate(days[days.length - 1].date)}.
      </EmptyState>
    );
  }

  // Sans jour choisi, ou si le jour choisi s'est rempli, on montre le premier libre.
  const chosen = days.find((day) => day.date === date && day.status === "free");
  const day = chosen ?? days.find((candidate) => candidate.date === earliest.date)!;

  return (
    <div>
      <DayStrip
        days={days}
        selected={day.date}
        earliest={earliest.date}
        onSelect={(next) => onChange(next, null)}
      />
      <TimeGrid
        day={day}
        minutes={minutes}
        step={salon.slotStepMinutes}
        onSelect={(time) => onChange(day.date, time)}
      />
    </div>
  );
}

/* -------------------------------------------------------------------- Jours */

function DayStrip({
  days,
  selected,
  earliest,
  onSelect,
}: {
  days: DayView[];
  selected: LocalDate;
  earliest: LocalDate;
  onSelect: (date: LocalDate) => void;
}) {
  // Unique dans le document, qui garde masquées les pages déjà visitées.
  const group = useId();
  const strip = useRef<HTMLDivElement>(null);
  const hasScrolled = useRef(false);

  // Garde le jour choisi à l'écran, y compris au clavier et au retour.
  useEffect(() => {
    const container = strip.current;
    const chip = container?.querySelector<HTMLElement>(`[data-date="${selected}"]`);
    if (!container || !chip) return;
    const { left, right } = chip.getBoundingClientRect();
    const frame = container.getBoundingClientRect();
    if (left < frame.left + 20 || right > frame.right - 20) {
      container.scrollBy({
        left: left - frame.left - 20,
        behavior: hasScrolled.current ? "smooth" : "instant",
      });
    }
    hasScrolled.current = true;
  }, [selected]);

  const page = (direction: 1 | -1) => {
    const container = strip.current;
    container?.scrollBy({ left: direction * container.clientWidth * 0.8, behavior: "smooth" });
  };

  const months = groupBy(days, (day) => formatMonth(day.date));

  return (
    <div role="group" aria-labelledby={`${group}-titre`} className="min-w-0">
      <div className="flex h-11 items-center justify-between gap-3">
        <p id={`${group}-titre`} className="text-lg font-semibold tracking-tight">
          Quel jour&nbsp;?
        </p>
        <div className="flex items-center gap-1">
          {selected !== earliest && (
            <Button variant="ghost" className="px-3 max-md:-mr-3" onClick={() => onSelect(earliest)}>
              Au plus tôt
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            aria-label="Jours précédents"
            onClick={() => page(-1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden md:inline-flex"
            aria-label="Jours suivants"
            onClick={() => page(1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>

      <div
        ref={strip}
        className="-mx-5 flex gap-4 overflow-x-auto px-5 pt-1 pb-3 [scrollbar-width:none] md:-mx-2 md:px-2"
      >
        {[...months].map(([month, monthDays]) => (
          <div key={month} className="shrink-0">
            <p className="sticky left-0 mb-2 w-fit text-sm font-medium text-muted">
              {capitalize(month)}
            </p>
            <div className="flex gap-2">
              {monthDays.map((day) => (
                <DayChip
                  key={day.date}
                  day={day}
                  group={group}
                  checked={day.date === selected}
                  onSelect={() => onSelect(day.date)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DayChip({
  day,
  group,
  checked,
  onSelect,
}: {
  day: DayView;
  /** Nom du groupe de boutons radio. */
  group: string;
  checked: boolean;
  onSelect: () => void;
}) {
  const isFree = day.status === "free";
  const count = day.times.length;
  const caption = day.status === "free" ? `${count} libre${count > 1 ? "s" : ""}` : DAY_STATUS_LABEL[day.status];
  return (
    <label
      data-date={day.date}
      className={cn(
        "relative grid h-24 w-[4.25rem] shrink-0 content-center justify-items-center rounded-md transition-colors duration-150 focus-ring-within",
        !isFree && "bg-canvas text-muted",
        isFree && !checked && "cursor-pointer ring-1 ring-line-strong ring-inset hover:bg-canvas hover:ring-ink",
        checked && "bg-ink text-paper",
      )}
    >
      <input
        type="radio"
        name={group}
        value={day.date}
        checked={checked}
        disabled={!isFree}
        onChange={onSelect}
        aria-label={`${formatLocalDate(day.date)}, ${isFree ? `${count} créneau${count > 1 ? "x" : ""} libre${count > 1 ? "s" : ""}` : caption}`}
        className="absolute inset-0 cursor-[inherit] appearance-none focus-visible:shadow-none focus-visible:outline-none"
      />
      <span aria-hidden className="text-sm">
        {formatWeekdayShort(day.date)}
      </span>
      <span aria-hidden className={cn("font-brand text-2xl leading-8", !isFree && "font-medium")}>
        {Number(day.date.slice(8))}
      </span>
      <span
        aria-hidden
        className={cn("text-xs tabular-nums", isFree && "font-semibold", isFree && !checked && "text-ember")}
      >
        {caption}
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------- Heures */

/** L'heure du visiteur diffère-t-elle de celle du salon ? */
function isElsewhere(): boolean {
  const now = new Date();
  const wall = toLocal(now, SALON_TIME_ZONE).minutes;
  const own = toLocal(now, Intl.DateTimeFormat().resolvedOptions().timeZone).minutes;
  return wall !== own;
}

function TimeGrid({
  day,
  minutes,
  step,
  onSelect,
}: {
  day: DayView;
  minutes: number | null;
  step: number;
  onSelect: (minutes: number) => void;
}) {
  const group = useId();
  return (
    <fieldset className="mt-4 min-w-0">
      <legend className="float-left mb-1 w-full text-lg font-semibold tracking-tight">
        {capitalize(formatLocalDate(day.date))}
      </legend>
      {isElsewhere() && (
        <p className="clear-both text-sm text-muted">Heures de Lyon, au fuseau de Paris.</p>
      )}
      {splitDay(day.times).map((part) => (
        <div key={part.name} role="group" aria-label={part.name} className="clear-both pt-3">
          <h3 aria-hidden className="mb-2 text-sm font-medium text-muted">
            {part.name}
          </h3>
          <TimeRows times={part.times} step={step}>
            {(time) => (
              <label
                key={time}
                className={cn(
                  "relative grid h-12 cursor-pointer place-items-center rounded-md text-base font-semibold tabular-nums transition-colors duration-150 focus-ring-within",
                  time === minutes
                    ? "bg-ink text-paper"
                    : "ring-1 ring-line-strong ring-inset hover:bg-canvas hover:ring-ink",
                )}
              >
                <input
                  type="radio"
                  name={group}
                  value={time}
                  checked={time === minutes}
                  onChange={() => onSelect(time)}
                  className="absolute inset-0 cursor-[inherit] appearance-none focus-visible:shadow-none focus-visible:outline-none"
                />
                {formatClock(time)}
              </label>
            )}
          </TimeRows>
        </div>
      ))}
    </fieldset>
  );
}

/**
 * Une ligne par heure, une colonne par pas : 14:30 est toujours au même
 * endroit, et une dent courte marque ce qui est déjà pris.
 */
function TimeRows({
  times,
  step,
  children,
}: {
  times: number[];
  step: number;
  children: (time: number) => ReactNode;
}) {
  const perHour = HOUR / MINUTE / step;
  // Au-delà de quatre colonnes, les cibles deviendraient trop étroites.
  if (perHour > 4) {
    return <div className="grid grid-cols-4 gap-2">{times.map(children)}</div>;
  }
  const hours = [...new Set(times.map((time) => Math.floor(time / 60)))];
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${perHour}, minmax(0, 1fr))` }}>
      {hours.flatMap((hour) =>
        Array.from({ length: perHour }, (_, index) => {
          const time = hour * 60 + index * step;
          if (times.includes(time)) return children(time);
          return (
            <span key={time} aria-hidden className="grid h-12 justify-center rounded-md bg-canvas">
              <span className="h-3 w-1 rounded-b-full bg-line-strong/50" />
            </span>
          );
        }),
      )}
    </div>
  );
}

function ScheduleFallback() {
  return (
    <div role="status">
      <span className="sr-only">Recherche des créneaux…</span>
      <div className="flex h-11 items-center">
        <p aria-hidden className="text-lg font-semibold tracking-tight">Quel jour ?</p>
      </div>
      <Skeleton className="mt-1 mb-2 h-5 w-28" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 10 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-[4.25rem] shrink-0" />
        ))}
      </div>
      <Skeleton className="mt-7 h-6 w-44" />
      <div className="mt-11 grid grid-cols-4 gap-2">
        {Array.from({ length: 12 }, (_, index) => (
          <Skeleton key={index} className="h-12" />
        ))}
      </div>
    </div>
  );
}

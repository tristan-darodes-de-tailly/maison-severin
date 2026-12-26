"use client";

import { Copy, Plus, X } from "lucide-react";
import type { WeeklyRange } from "@/domain/booking";
import { formatClock, parseClock } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { capitalize, formatDuration, weekdayName } from "@/lib/format";
import type { Weekday } from "@/lib/time";
import { Button } from "../ui/button";
import { FieldError } from "../ui/field";

/** Plage en cours de saisie : l'heure peut être incomplète. */
export interface DraftRange {
  key: string;
  weekday: Weekday;
  start: string;
  end: string;
}

const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
let lastKey = 0;
const newKey = () => `plage-${++lastKey}`;

export const toDraft = (ranges: { weekday: number; startMinute: number; endMinute: number }[]) =>
  ranges.map(
    (range, index): DraftRange => ({
      key: `initiale-${index}`,
      weekday: range.weekday as Weekday,
      start: formatClock(range.startMinute),
      end: formatClock(range.endMinute),
    }),
  );

/** Une heure incomplète vaut une plage vide, que la validation refuse au bon jour. */
export const toRanges = (draft: DraftRange[]): WeeklyRange[] =>
  draft.map(({ weekday, start, end }) => ({
    weekday,
    startMinute: parseClock(start) ?? 0,
    endMinute: parseClock(end) ?? 0,
  }));

const minutesOf = (draft: DraftRange[]) =>
  toRanges(draft).reduce((sum, range) => sum + Math.max(0, range.endMinute - range.startMinute), 0);

/** Proposition pour une nouvelle plage : après la dernière, ou la matinée. */
function nextRange(day: DraftRange[]): Pick<DraftRange, "start" | "end"> {
  const last = Math.max(0, ...day.map(({ end }) => parseClock(end) ?? 0));
  if (last === 0) return { start: "09:00", end: "13:00" };
  const start = Math.min(last + 60, 23 * 60);
  return { start: formatClock(start), end: formatClock(Math.min(start + 4 * 60, 24 * 60 - 1)) };
}

/** Semaine type, à plusieurs plages par jour. Sert à l'équipe et au salon. */
export function WeekHoursEditor({
  value,
  onChange,
  errors,
  offLabel,
}: {
  value: DraftRange[];
  onChange: (value: DraftRange[]) => void;
  errors: Record<string, string>;
  /** Mot pour un jour sans plage : « Repos », « Fermé ». */
  offLabel: string;
}) {
  const update = (key: string, change: Partial<DraftRange>) =>
    onChange(value.map((range) => (range.key === key ? { ...range, ...change } : range)));

  return (
    // La mise en page suit la largeur de la carte, étroite sur tablette aussi.
    <div className="@container">
      <ol className="divide-y divide-line border-y border-line">
        {WEEKDAYS.map((weekday) => {
          const day = value.filter((range) => range.weekday === weekday);
          const name = weekdayName(weekday);
          const previous = value.filter((range) => range.weekday === weekday - 1);
          const error = errors[`ranges.jour-${weekday}`] ?? errors[`jour-${weekday}`];
          return (
            <li key={weekday} className="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1 py-2 @min-[32rem]:grid-cols-[6rem_1fr_auto]">
              <span className="flex h-11 items-center font-semibold">{capitalize(name)}</span>
              <div className={cn("grid gap-2 @max-[32rem]:order-3 @max-[32rem]:col-span-2", day.length === 0 && "@max-[32rem]:-mt-3")}>
                {day.length === 0 && (
                  <span className="flex items-center text-muted @min-[32rem]:h-11">{offLabel}</span>
                )}
                {day.map((range, index) => (
                  <div key={range.key} className="flex items-center gap-2">
                    <TimeInput
                      label={`${capitalize(name)}, plage ${index + 1}, début`}
                      value={range.start}
                      isInvalid={!!error}
                      onChange={(start) => update(range.key, { start })}
                    />
                    <span className="text-muted">à</span>
                    <TimeInput
                      label={`${capitalize(name)}, plage ${index + 1}, fin`}
                      value={range.end}
                      isInvalid={!!error}
                      onChange={(end) => update(range.key, { end })}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Retirer la plage ${index + 1} du ${name}`}
                      onClick={() => onChange(value.filter(({ key }) => key !== range.key))}
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                ))}
                <FieldError>{error}</FieldError>
              </div>
              <div className="flex gap-1 @max-[32rem]:order-2 @max-[32rem]:-mr-3">
                {day.length === 0 && previous.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-11 @max-[32rem]:px-2"
                    onClick={() =>
                      onChange([
                        ...value,
                        ...previous.map((range) => ({ ...range, weekday, key: newKey() })),
                      ])
                    }
                  >
                    <Copy aria-hidden className="@max-[32rem]:hidden" />
                    Comme {weekdayName(weekday - 1)}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11"
                  aria-label={`Ajouter une plage le ${name}`}
                  onClick={() =>
                    onChange([...value, { key: newKey(), weekday, ...nextRange(day) }])
                  }
                >
                  <Plus aria-hidden />
                  Plage
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="mt-3 text-sm text-muted tabular-nums">
        {minutesOf(value) > 0 ? `${formatDuration(minutesOf(value))} par semaine` : "Aucune heure"}
      </p>
    </div>
  );
}

function TimeInput({
  label,
  value,
  isInvalid,
  onChange,
}: {
  label: string;
  value: string;
  isInvalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="time"
      step={300}
      aria-label={label}
      aria-invalid={isInvalid || undefined}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
      className="h-11 w-26 appearance-none rounded-md bg-paper px-3 [&::-webkit-calendar-picker-indicator]:hidden tabular-nums ring-1 ring-line-strong ring-inset hover:ring-ink focus:ring-2 focus:ring-ink focus:outline-none aria-invalid:bg-danger-wash aria-invalid:ring-2 aria-invalid:ring-danger"
    />
  );
}

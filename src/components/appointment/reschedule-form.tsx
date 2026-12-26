"use client";

import { useActionState, useId, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { ANY_STYLIST, formatClock } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { formatLocalDateShort } from "@/lib/format";
import type { LocalDate } from "@/lib/time";
import { rescheduleByToken, type RescheduleState } from "@/server/booking/actions";
import type { BookingCalendar } from "@/server/booking/calendar";
import { SchedulePicker } from "../booking/schedule-picker";
import type { FlowSalon } from "../booking/types";
import { useCalendar, type CalendarState } from "../booking/use-calendar";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

interface RescheduleFormProps {
  token: string;
  salon: FlowSalon;
  /** Horaire actuel, retiré des choix. */
  current: { date: LocalDate; minutes: number };
  /** Coiffeur prévu ; `null` s'il ne prend plus de rendez-vous. */
  stylist: { slug: string; firstName: string } | null;
  anyStylist: boolean;
}

function withoutCurrent(
  calendar: BookingCalendar,
  current: RescheduleFormProps["current"],
): BookingCalendar {
  return {
    days: calendar.days.map((day) =>
      day.date === current.date
        ? { ...day, slots: day.slots.filter((slot) => slot.minutes !== current.minutes) }
        : day,
    ),
  };
}

export function RescheduleForm({ token, salon, current, stylist, anyStylist }: RescheduleFormProps) {
  const { state, reload } = useCalendar(`/rendez-vous/${token}/disponibilites`);
  const calendar: CalendarState =
    state.status === "ready"
      ? { status: "ready", calendar: withoutCurrent(state.calendar, current) }
      : state;

  const [who, setWho] = useState(stylist && !anyStylist ? stylist.slug : ANY_STYLIST);
  const [date, setDate] = useState<LocalDate | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const choose = (nextDate: LocalDate | null, nextMinutes: number | null) => {
    setDate(nextDate);
    setMinutes(nextMinutes);
  };

  const [{ message, unavailable }, action, isPending] = useActionState(
    async (previous: RescheduleState, form: FormData) => {
      const result = await rescheduleByToken(previous, form);
      if (result.unavailable) {
        reload();
        setMinutes(null);
      }
      return result;
    },
    {},
  );

  // « Toute l'équipe » n'a de sens que si un autre coiffeur sait faire.
  const hasOthers =
    state.status === "ready" &&
    state.calendar.days.some((day) => day.present.some((slug) => slug !== stylist?.slug));
  const isReady = date !== null && minutes !== null;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 pt-5 pb-32 lg:pb-8">
        {(message || (unavailable && !isReady)) && (
          <Alert tone="error">{message ?? unavailable}</Alert>
        )}
        {stylist && hasOthers && (
          <StylistSwitch
            stylist={stylist}
            value={who}
            onChange={(slug) => {
              setWho(slug);
              choose(null, null);
            }}
          />
        )}
        <SchedulePicker
          calendar={calendar}
          stylist={who}
          date={date}
          minutes={minutes}
          salon={salon}
          onChange={choose}
          onRetry={reload}
        />
      </div>

      <form
        action={action}
        className="z-30 flex items-center gap-4 border-t border-line bg-paper py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:pr-[max(1.25rem,env(safe-area-inset-right))] max-lg:pl-[max(1.25rem,env(safe-area-inset-left))] lg:sticky lg:bottom-0"
      >
        <input type="hidden" name="jeton" value={token} />
        <input type="hidden" name="coiffeur" value={who} />
        <input type="hidden" name="jour" value={date ?? ""} />
        <input type="hidden" name="heure" value={minutes === null ? "" : formatClock(minutes)} />
        <p className="min-w-0 flex-1" aria-live="polite">
          <span className="block text-sm text-muted">Nouvel horaire</span>
          <span className="block truncate font-semibold tabular-nums">
            {isReady ? `${formatLocalDateShort(date)}, ${formatClock(minutes)}` : "À choisir"}
          </span>
        </p>
        <Button type="submit" size="lg" disabled={!isReady || isPending} aria-busy={isPending}>
          {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
          Déplacer
        </Button>
      </form>
    </>
  );
}

function StylistSwitch({
  stylist,
  value,
  onChange,
}: {
  stylist: { slug: string; firstName: string };
  value: string;
  onChange: (slug: string) => void;
}) {
  const group = useId();
  const options = [
    { slug: stylist.slug, label: `Avec ${stylist.firstName}` },
    { slug: ANY_STYLIST, label: "Toute l’équipe" },
  ];
  return (
    <fieldset>
      <legend className="sr-only">Avec qui ?</legend>
      <div className="grid grid-cols-2 gap-1 rounded-md bg-sunken p-1 sm:max-w-sm">
        {options.map(({ slug, label }) => (
          <label
            key={slug}
            className={cn(
              "relative grid h-11 cursor-pointer place-items-center rounded-sm font-semibold transition-colors focus-ring-within",
              slug === value ? "bg-paper shadow-raised" : "text-soft hover:text-ink",
            )}
          >
            <input
              type="radio"
              name={group}
              value={slug}
              checked={slug === value}
              onChange={() => onChange(slug)}
              className="absolute inset-0 cursor-[inherit] appearance-none focus-visible:shadow-none focus-visible:outline-none"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { formatClock } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { MINUTE, SALON_TIME_ZONE, toLocal, type LocalDate } from "@/lib/time";
import type { AgendaStylist } from "@/server/salon/agenda";
import { Button } from "../../ui/button";
import { SelectField, TextField } from "../../ui/field";
import {
  judgeSlot,
  nearestFree,
  quartersOf,
  type SlotChoice,
  type SlotDemand,
  type SlotVerdict,
} from "./slot-check";
import type { DayPlanning } from "./use-day-planning";

const ANY = "tous";
const SUGGESTIONS = 4;

/** Coiffeur, jour et heure, contrôlés à chaque changement. */
export function SlotFields({
  team,
  demand,
  durationMinutes,
  choice,
  onChange,
  day,
  onRetry,
  verdict,
  now,
  today,
  allowAny = false,
  current,
}: {
  team: AgendaStylist[];
  demand: SlotDemand;
  durationMinutes: number;
  choice: SlotChoice;
  onChange: (choice: SlotChoice) => void;
  day: DayPlanning;
  onRetry: () => void;
  verdict: SlotVerdict | null;
  now: number;
  today: LocalDate;
  /** Propose « Premier disponible ». */
  allowAny?: boolean;
  /** Place actuelle d'un rendez-vous que l'on déplace : elle n'est pas à proposer. */
  current?: SlotChoice;
}) {
  const { planning } = day;
  const hasDemand = demand.blockedMinutes > 0;
  const clock = toLocal(now, SALON_TIME_ZONE);
  const quarters = quartersOf(planning, choice.date);
  const isCurrent = (minutes: number | null) =>
    current !== undefined &&
    choice.date === current.date &&
    choice.stylistId === current.stylistId &&
    minutes === current.minutes;
  const isFree = (minutes: number) =>
    !isCurrent(minutes) &&
    planning !== null &&
    judgeSlot(planning, demand, { ...choice, minutes }, new Date(now)).kind === "free";
  const free = hasDemand ? quarters.filter(isFree) : [];
  const ahead = free.filter((minutes) => choice.date > clock.date || minutes >= clock.minutes - 15);
  const hintOf = (minutes: number) => {
    if (isCurrent(minutes)) return " · actuelle";
    return hasDemand && planning && !free.includes(minutes) ? " · indisponible" : "";
  };
  const options =
    choice.minutes === null || quarters.includes(choice.minutes)
      ? quarters
      : [...quarters, choice.minutes].sort((a, b) => a - b);

  const canDo = (stylist: AgendaStylist) => {
    const skills = planning?.stylists.find(({ id }) => id === stylist.id)?.serviceIds;
    return (
      !skills ||
      stylist.id === demand.keptBy ||
      demand.serviceIds.every((service) => skills.includes(service))
    );
  };

  return (
    <div className="grid gap-4">
      <SelectField
        label="Coiffeur"
        value={choice.stylistId ?? ANY}
        onChange={(event) => {
          const { value } = event.currentTarget;
          onChange({ ...choice, stylistId: value === ANY ? null : value });
        }}
      >
        {allowAny && <option value={ANY}>Premier disponible</option>}
        {team
          .filter(({ active, id }) => active || id === choice.stylistId)
          .map((stylist) => (
            <option key={stylist.id} value={stylist.id} disabled={!canDo(stylist)}>
              {stylist.firstName}
              {canDo(stylist) ? "" : " (ne réalise pas tout)"}
            </option>
          ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-4">
        <TextField
          label="Jour"
          type="date"
          min={today}
          value={choice.date}
          onChange={(event) => {
            const { value } = event.currentTarget;
            if (value) onChange({ ...choice, date: value });
          }}
        />
        <SelectField
          label="Heure"
          value={choice.minutes ?? ""}
          onChange={(event) => onChange({ ...choice, minutes: Number(event.currentTarget.value) })}
        >
          <option value="" disabled>
            Choisir
          </option>
          {options.map((minutes) => (
            <option key={minutes} value={minutes}>
              {formatClock(minutes)}
              {hintOf(minutes)}
            </option>
          ))}
        </SelectField>
      </div>

      <div role="status" className="grid gap-2">
        <SlotNote
          {...{ day, verdict, hasDemand, choice, durationMinutes, team }}
          isCurrent={isCurrent(choice.minutes)}
        />
        {day.status === "error" && (
          <Button size="sm" variant="outline" className="justify-self-start" onClick={onRetry}>
            Réessayer
          </Button>
        )}
      </div>

      {planning && hasDemand && (verdict?.kind !== "free" || isCurrent(choice.minutes)) && (
        <div>
          <p className="text-sm font-semibold">
            {ahead.length > 0
              ? "Heures libres ce jour-là"
              : `Aucune ${isCurrent(choice.minutes) ? "autre " : ""}heure libre ce jour-là`}
          </p>
          {ahead.length > 0 && (
            <div className="mt-2 grid grid-cols-4 gap-2">
              {nearestFree(ahead, choice.minutes, SUGGESTIONS).map((minutes) => (
                <Button
                  key={minutes}
                  variant="outline"
                  className="px-0 tabular-nums"
                  onClick={() => onChange({ ...choice, minutes })}
                >
                  {formatClock(minutes)}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SlotNote({
  day,
  verdict,
  hasDemand,
  choice,
  durationMinutes,
  team,
  isCurrent,
}: {
  day: DayPlanning;
  verdict: SlotVerdict | null;
  hasDemand: boolean;
  choice: SlotChoice;
  durationMinutes: number;
  team: AgendaStylist[];
  isCurrent: boolean;
}) {
  const style = "flex min-h-11 items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium [&_svg]:size-4.5 [&_svg]:shrink-0";
  if (day.status === "error") {
    return (
      <p className={cn(style, "bg-danger-wash text-danger")}>
        <CircleAlert aria-hidden />
        L’agenda de ce jour ne se charge pas.
      </p>
    );
  }
  if (!hasDemand) {
    return (
      <p className={cn(style, "bg-canvas text-muted")}>
        L’heure sera contrôlée dès qu’une prestation est choisie.
      </p>
    );
  }
  if (day.status === "loading") {
    return (
      <p className={cn(style, "bg-canvas text-muted")}>
        <LoaderCircle aria-hidden className="animate-spin" />
        Lecture de l’agenda…
      </p>
    );
  }
  if (!verdict || choice.minutes === null) {
    return <p className={cn(style, "bg-canvas text-muted")}>Choisissez une heure.</p>;
  }
  if (isCurrent) {
    return (
      <p className={cn(style, "bg-canvas text-muted")}>
        C’est la place actuelle. Changez de jour, d’heure ou de coiffeur.
      </p>
    );
  }
  if (verdict.kind === "refused") {
    return (
      <p className={cn(style, "bg-danger-wash text-danger")}>
        <CircleAlert aria-hidden />
        {verdict.message}
      </p>
    );
  }
  const stylist = team.find(({ id }) => id === verdict.stylistId);
  return (
    <p className={cn(style, "bg-completed-wash text-completed")}>
      <CircleCheck aria-hidden />
      <span>
        Libre avec {stylist?.firstName}, de {formatClock(choice.minutes)} à{" "}
        {formatClock(choice.minutes + durationMinutes)}.
      </span>
    </p>
  );
}

/** Minutes occupées par un rendez-vous existant. */
export const blockedMinutesOf = (appointment: { start: number; blockedUntil: number }) =>
  Math.round((appointment.blockedUntil - appointment.start) / MINUTE);

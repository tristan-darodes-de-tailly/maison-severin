"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { contains } from "@/domain/booking";
import { formatClock } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { fromLocal, MINUTE, toLocal } from "@/lib/time";
import { salonMessage } from "@/server/booking/errors";
import type { AgendaAbsence, AgendaAppointment, AgendaData } from "@/server/salon/agenda";
import { AppointmentBlock } from "./appointment-block";
import { nameOf } from "./appointment-look";
import {
  conflictAt,
  heightOf,
  hoursOf,
  markOf,
  minutesAt,
  PIXELS_PER_MINUTE,
  QUARTER_HEIGHT,
  refusalOf,
  SNAP,
  topOf,
  workOf,
  zonesOf,
  type AgendaColumn,
  type HourRange,
} from "./geometry";
import { useDrag, type DragTarget } from "./use-drag";

const HEADER_HEIGHT = 64;
/** Colonne des heures, qui recouvre la gauche de la grille. */
const GUTTER_WIDTH = 52;

export interface GridColumn extends AgendaColumn {
  header: ReactNode;
  /** Colonne de la personne connectée : la grille s'ouvre dessus. */
  isOwn?: boolean;
  /** Nom accessible : « Nina, 7 rendez-vous ». */
  name: string;
}

export interface DropRequest {
  appointment: AgendaAppointment;
  stylistId: string;
  start: number;
}

interface TimeGridProps {
  data: AgendaData;
  appointments: AgendaAppointment[];
  columns: GridColumn[];
  now: number;
  highlightedId: string | null;
  onOpen: (appointment: AgendaAppointment) => void;
  onOpenAbsence: (absence: AgendaAbsence) => void;
  onCreate: (slot: { stylistId: string; date: string; minutes: number }) => void;
  onDragChange: (isDragging: boolean) => void;
  onDrop: (request: DropRequest) => void;
  onRefusedDrop: (message: string) => void;
}

/** Grille horaire au quart d'heure : une colonne par coiffeur, ou par jour. */
export function TimeGrid({
  data,
  appointments,
  columns,
  now,
  highlightedId,
  onOpen,
  onOpenAbsence,
  onCreate,
  onDragChange,
  onDrop,
  onRefusedDrop,
}: TimeGridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const hours = hoursOf(
    data,
    columns.map(({ date }) => date),
  );
  const height = (hours.endMinute - hours.startMinute) * PIXELS_PER_MINUTE;
  const hourMarks = Array.from(
    { length: (hours.endMinute - hours.startMinute) / 60 + 1 },
    (_, index) => hours.startMinute + index * 60,
  );
  const clock = toLocal(now);
  const isLive =
    columns.some(({ date }) => date === clock.date) &&
    clock.minutes >= hours.startMinute &&
    clock.minutes <= hours.endMinute;

  const judge = (target: DragTarget): { start: number; refusal: string | null } => {
    const { appointment, column, minutes } = target;
    const start = fromLocal(column.date, minutes).getTime();
    const place = { stylistId: column.stylistId, start };
    const code = refusalOf(data.planning, appointments, appointment, place, new Date(now));
    if (!code) return { start, refusal: null };
    const wanted = { start, end: start + appointment.blockedUntil - appointment.start };
    const conflict =
      code === "slot_taken"
        ? conflictAt(appointments, column.stylistId, wanted, appointment.id)
        : null;
    const refusal = conflict
      ? `Déjà pris par ${nameOf(conflict)}, jusqu’à ${formatTime(conflict.blockedUntil)}.`
      : salonMessage(code);
    return { start, refusal };
  };

  const { target, grab, wasDragged } = useDrag({
    scroller,
    headerHeight: HEADER_HEIGHT,
    columns,
    hours,
    onStart: () => onDragChange(true),
    onEnd: (dropped) => {
      onDragChange(false);
      if (!dropped) return;
      const { appointment, column } = dropped;
      const { start, refusal } = judge(dropped);
      if (start === appointment.start && column.stylistId === appointment.stylistId) return;
      if (refusal) onRefusedDrop(refusal);
      else onDrop({ appointment, stylistId: column.stylistId, start });
    },
  });

  // Ouvre la grille sur l'heure qu'il est, ou sur le rendez-vous demandé.
  const view = columns.map(({ key }) => key).join(" ");
  const focusTop = useRef(0);
  useEffect(() => {
    const highlighted = appointments.find(({ id }) => id === highlightedId);
    const instant = highlighted?.start ?? (isLive ? now : null);
    focusTop.current = instant === null ? 0 : Math.max(0, topOf(instant, hours) - 2 * 60 * PIXELS_PER_MINUTE);
  });
  useEffect(() => {
    const own = scroller.current?.querySelector<HTMLElement>("[data-own]");
    const left = own ? own.offsetLeft - GUTTER_WIDTH : 0;
    scroller.current?.scrollTo({ top: focusTop.current, left, behavior: "instant" });
  }, [view]);

  return (
    <div
      ref={scroller}
      role="region"
      aria-label="Grille de l’agenda"
      // Un jour sans rendez-vous se fait défiler au clavier aussi.
      tabIndex={0}
      className={cn(
        "relative isolate max-h-[max(28rem,calc(100dvh-11.25rem))] overflow-auto rounded-lg bg-paper ring-1 ring-line",
        target && "cursor-grabbing select-none [&_*]:cursor-grabbing",
      )}
    >
      <div
        className="grid min-w-max"
        style={{ gridTemplateColumns: `${GUTTER_WIDTH}px repeat(${columns.length}, minmax(6.75rem, 1fr))` }}
      >
        <div
          className="sticky top-0 left-0 z-30 border-b border-line-strong bg-paper"
          style={{ height: HEADER_HEIGHT }}
        />
        {columns.map((column) => (
          <div
            key={column.key}
            className={cn(
              "sticky top-0 z-20 flex min-w-0 items-center border-b border-l border-b-line-strong border-l-line bg-paper px-3",
              column.isOwn && "shadow-[inset_0_-3px_0_var(--color-vermilion)]",
            )}
            style={{ height: HEADER_HEIGHT }}
          >
            {column.header}
          </div>
        ))}

        <div aria-hidden className="sticky left-0 z-10 bg-paper" style={{ height }}>
          {hourMarks.slice(0, -1).map((minute, index) => (
            <span
              key={minute}
              className={cn(
                "absolute right-2 text-xs text-muted tabular-nums",
                index === 0 ? "top-0.5" : "-translate-y-1/2",
              )}
              style={index === 0 ? undefined : { top: (minute - hours.startMinute) * PIXELS_PER_MINUTE }}
            >
              {minute / 60}&nbsp;h
            </span>
          ))}
          {isLive && (
            <span
              className="absolute right-0 z-10 -translate-y-1/2 rounded-l-sm bg-vermilion px-1.5 text-xs font-semibold tabular-nums"
              style={{ top: topOf(now, hours) }}
            >
              {formatClock(clock.minutes)}
            </span>
          )}
        </div>

        {columns.map((column) => (
          <Lane
            key={column.key}
            {...{ data, appointments, column, hours, height, now, highlightedId }}
            {...{ onOpenAbsence, onCreate, grab }}
            isDragging={target !== null}
            draggedId={target?.appointment.id ?? null}
            nowTop={isLive && column.date === clock.date ? topOf(now, hours) : null}
            onOpen={(appointment) => !wasDragged() && onOpen(appointment)}
          >
            {target?.column.key === column.key && (
              <DropGhost target={target} judgement={judge(target)} hours={hours} />
            )}
          </Lane>
        ))}
      </div>
    </div>
  );
}

function Lane({
  data,
  appointments,
  column,
  hours,
  height,
  now,
  highlightedId,
  isDragging,
  draggedId,
  nowTop,
  grab,
  onOpen,
  onOpenAbsence,
  onCreate,
  children,
}: Pick<
  TimeGridProps,
  "data" | "appointments" | "now" | "highlightedId" | "onOpen" | "onOpenAbsence" | "onCreate"
> & {
  column: GridColumn;
  hours: HourRange;
  height: number;
  isDragging: boolean;
  draggedId: string | null;
  /** Position de l'heure courante, si la colonne montre aujourd'hui. */
  nowTop: number | null;
  grab: (appointment: AgendaAppointment) => (event: PointerEvent<HTMLButtonElement>) => void;
  children: ReactNode;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const work = workOf(data, column);
  const mine = appointments.filter(
    (appointment) =>
      appointment.stylistId === column.stylistId &&
      appointment.status !== "cancelled" &&
      toLocal(appointment.start).date === column.date,
  );
  const canCreate = column.date >= data.today;

  /** Quart d'heure libre sous le pointeur. */
  const freeAt = (event: { clientY: number; currentTarget: Element }): number | null => {
    if (!canCreate) return null;
    const minutes = minutesAt(event.clientY - event.currentTarget.getBoundingClientRect().top, hours);
    const start = fromLocal(column.date, minutes).getTime();
    const quarter = { start, end: start + SNAP * MINUTE };
    const isTaken = conflictAt(mine, column.stylistId, quarter) !== null;
    return !isTaken && work.some((interval) => contains(interval, quarter)) ? minutes : null;
  };

  return (
    <div
      role="group"
      aria-label={column.name}
      data-column={column.key}
      data-own={column.isOwn || undefined}
      className="relative border-l border-line"
      style={{ height }}
    >
      {/* Fond : lignes d'heure pleines, demi-heures et quarts plus pâles. */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          backgroundImage: [
            `repeating-linear-gradient(to bottom, var(--color-line) 0 1px, transparent 1px ${QUARTER_HEIGHT * 4}px)`,
            `repeating-linear-gradient(to bottom, color-mix(in srgb, var(--color-line) 55%, transparent) 0 1px, transparent 1px ${QUARTER_HEIGHT}px)`,
          ].join(","),
        }}
        onPointerMove={(event) => event.pointerType === "mouse" && setHovered(freeAt(event))}
        onPointerLeave={() => setHovered(null)}
        onClick={(event) => {
          const minutes = freeAt(event);
          if (minutes === null) return;
          setHovered(null);
          onCreate({ stylistId: column.stylistId, date: column.date, minutes });
        }}
      />

      {zonesOf(data, column, hours).map((zone) => {
        const size = heightOf(zone);
        const style = { top: topOf(zone.start, hours), height: size };
        const look = cn(
          "absolute inset-x-0 flex justify-center overflow-hidden bg-canvas/90 hatched text-xs text-muted",
          size > 220 ? "items-start pt-8" : "items-center",
        );
        const label = zone.label && size >= 20 && (
          <span className="max-w-[calc(100%-0.75rem)] truncate rounded-sm bg-canvas px-1.5 py-0.5 font-medium">
            {zone.label}
          </span>
        );
        const { absence } = zone;
        return absence && absence.kind !== "closure" ? (
          <button
            key={`${absence.id}-${zone.start}`}
            type="button"
            style={style}
            onClick={() => onOpenAbsence(absence)}
            className={cn(look, "bg-sunken/80 transition-colors hover:bg-sunken")}
            aria-label={`${zone.label}, ${formatTime(zone.start)} – ${formatTime(zone.end)}`}
          >
            {label}
          </button>
        ) : (
          <div key={zone.start} style={style} className={look}>
            {label}
          </div>
        );
      })}

      {/* Sous les rendez-vous : un trait par-dessus les noms aurait l'air d'une rature. */}
      {nowTop !== null && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 bg-vermilion"
          style={{ top: nowTop }}
        />
      )}

      {hovered !== null && !isDragging && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-1 flex items-center gap-1 rounded-b-md border-t-[3px] border-ink bg-sunken px-2 text-xs font-semibold tabular-nums"
          style={{
            top: (hovered - hours.startMinute) * PIXELS_PER_MINUTE,
            height: QUARTER_HEIGHT - 2,
          }}
        >
          <Plus className="size-3.5" />
          {formatClock(hovered)}
        </span>
      )}

      {mine.map((appointment) => (
        <AppointmentBlock
          key={appointment.id}
          appointment={appointment}
          mark={markOf(data, appointment, now)}
          style={{ top: topOf(appointment.start, hours) }}
          isDragged={appointment.id === draggedId}
          isHighlighted={appointment.id === highlightedId}
          onOpen={() => onOpen(appointment)}
          onPointerDown={appointment.status === "confirmed" ? grab(appointment) : undefined}
        />
      ))}
      {children}
    </div>
  );
}

/** Aperçu aimanté : noir quand la place convient, rouge et motivé sinon. */
function DropGhost({
  target: { appointment, minutes },
  judgement: { start, refusal },
  hours,
}: {
  target: DragTarget;
  judgement: { start: number; refusal: string | null };
  hours: HourRange;
}) {
  const length = appointment.blockedUntil - appointment.start;
  const height = Math.max(QUARTER_HEIGHT, (length / MINUTE) * PIXELS_PER_MINUTE) - 2;
  return (
    <div
      className="pointer-events-none absolute inset-x-1 z-20"
      style={{ top: (minutes - hours.startMinute) * PIXELS_PER_MINUTE, height }}
    >
      <div
        className={cn(
          "h-full overflow-hidden rounded-b-md border-t-[3px] px-2 pt-1 text-xs leading-[18px] shadow-overlay ring-2 ring-inset",
          refusal
            ? "border-danger bg-danger-wash/95 text-danger ring-danger"
            : "border-ink bg-paper/95 ring-ink",
        )}
      >
        <p className="truncate font-semibold tabular-nums">
          {formatTime(start)} {nameOf(appointment)}
        </p>
      </div>
      {refusal && (
        <p className="absolute top-full left-0 mt-1 w-max max-w-56 rounded-md bg-danger px-2.5 py-1.5 text-xs font-medium text-paper shadow-overlay">
          {refusal}
        </p>
      )}
      <p role="status" className="sr-only">
        {formatTime(start)}
        {refusal ? `, impossible : ${refusal}` : ", possible"}
      </p>
    </div>
  );
}

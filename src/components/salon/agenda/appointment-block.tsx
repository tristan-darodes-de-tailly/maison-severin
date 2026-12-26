"use client";

import type { CSSProperties, PointerEvent } from "react";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import type { AgendaAppointment } from "@/server/salon/agenda";
import { lookOf, nameOf, servicesOf, timesOf } from "./appointment-look";
import { heightOf, type AppointmentMark } from "./geometry";

/** Hauteurs, en pixels, à partir desquelles le bloc gagne une ligne de texte. */
const TWO_LINES = 42;
const THREE_LINES = 64;
const LINE = 18;

/**
 * Rendez-vous dans la grille : une dent du peigne, suspendue à son heure de
 * début. Le trait du haut marque l'instant, l'arrondi du bas la fin, et la
 * partie claire le battement.
 */
export function AppointmentBlock({
  appointment,
  mark,
  style,
  isDragged,
  isHighlighted,
  onOpen,
  onPointerDown,
}: {
  appointment: AgendaAppointment;
  mark: AppointmentMark | null;
  style: CSSProperties;
  isDragged: boolean;
  /** Vient d'être créé ou déplacé, ou ouvert depuis un autre écran. */
  isHighlighted: boolean;
  onOpen: () => void;
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
}) {
  const look = lookOf(appointment.status, mark);
  const Icon = look.icon;
  const body = heightOf({ start: appointment.start, end: appointment.end });
  const total = heightOf({ start: appointment.start, end: appointment.blockedUntil });
  const buffer = total - body;
  const name = nameOf(appointment);
  const services = servicesOf(appointment);
  const isCompact = body < THREE_LINES;
  const isShort = body < TWO_LINES;
  // Colonne étroite : l'icône du cas ordinaire laisse sa place au nom.
  const isOrdinary = appointment.status === "confirmed" && !mark;
  const icon = (
    <Icon
      aria-hidden
      className={cn("size-3.5 shrink-0", look.text, isOrdinary && "@max-[10.5rem]:hidden")}
      strokeWidth={2.25}
    />
  );
  const time = formatTime(appointment.start);

  return (
    <button
      type="button"
      data-appointment={appointment.id}
      title={isCompact ? `${timesOf(appointment)}, ${name}, ${services}` : undefined}
      onClick={onOpen}
      onPointerDown={onPointerDown}
      style={{ ...style, height: total - 2 }}
      className={cn(
        "@container absolute inset-x-1 flex flex-col text-left text-xs leading-[18px] select-none",
        "transition-[opacity,box-shadow,filter] duration-150 hover:z-10 hover:brightness-[0.965] focus-visible:z-10",
        "[-webkit-touch-callout:none]",
        onPointerDown && "cursor-grab active:cursor-grabbing",
        isDragged && "opacity-35",
        isHighlighted && "z-10 rounded-b-md shadow-raised ring-2 ring-ink",
      )}
    >
      <span
        className={cn(
          "flex w-full flex-col overflow-hidden border-t-[3px] px-2",
          look.body,
          buffer < 4 && "rounded-b-md",
          isShort ? "justify-center" : "pt-1",
        )}
        style={{ height: buffer < 4 ? total - 2 : body }}
      >
        {isCompact ? (
          <>
            <span className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate">
                <span className={cn("tabular-nums", !isShort && "@max-[10.5rem]:hidden")}>{time} </span>
                <span className="font-semibold">{name}</span>
              </span>
              {icon}
            </span>
            <span className={isShort ? "sr-only" : "truncate text-soft"}>
              <span className="hidden tabular-nums @max-[10.5rem]:inline">{time} </span>
              {services}
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-soft tabular-nums">
                {timesOf(appointment)}
              </span>
              {mark && (
                <span aria-hidden className={cn("truncate font-semibold @max-[10.5rem]:hidden", look.text)}>
                  {look.label}
                </span>
              )}
              {icon}
            </span>
            <span className="truncate text-sm font-semibold">{name}</span>
            <span
              className="overflow-hidden text-soft"
              style={{
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: Math.max(1, Math.floor((body - 48) / LINE)),
              }}
            >
              {services}
            </span>
          </>
        )}
        <span className="sr-only">{look.label}</span>
      </span>
      {buffer >= 4 && (
        <span className={cn("block w-full flex-1 rounded-b-md", look.buffer)} title="Battement" />
      )}
    </button>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { AgendaAppointment } from "@/server/salon/agenda";
import { nearestStart, type AgendaColumn, type HourRange } from "./geometry";

/** En deçà, un geste reste un clic. */
const MOUSE_THRESHOLD = 5;
/** Au doigt, il faut appuyer un instant : un geste direct fait défiler. */
const TOUCH_DELAY = 350;
const TOUCH_TOLERANCE = 8;
/** Bande du bord où la grille défile d'elle-même. */
const EDGE = 48;

export interface DragTarget {
  appointment: AgendaAppointment;
  column: AgendaColumn;
  minutes: number;
}

interface Session {
  appointment: AgendaAppointment;
  /** Distance entre le haut du bloc et le point saisi. */
  grip: number;
  origin: { x: number; y: number };
  point: { x: number; y: number };
  isActive: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

interface DragOptions {
  scroller: RefObject<HTMLElement | null>;
  /** Hauteur de l'en-tête collant, qui recouvre le haut de la grille. */
  headerHeight: number;
  columns: readonly AgendaColumn[];
  hours: HourRange;
  onStart: () => void;
  onEnd: (target: DragTarget | null) => void;
}

/**
 * Glisser-déposer au pointeur : souris, stylet ou doigt après un appui long.
 * Échap abandonne. Le menu « Déplacer… » offre la même chose sans glisser.
 */
export function useDrag(options: DragOptions) {
  const [target, setTarget] = useState<DragTarget | null>(null);
  const session = useRef<Session | null>(null);
  const targetRef = useRef<DragTarget | null>(null);
  const hasJustDragged = useRef(false);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const locate = useCallback(() => {
    const current = session.current;
    const { scroller, columns, hours } = latest.current;
    if (!current?.isActive || !scroller.current) return;
    const lanes = [...scroller.current.querySelectorAll<HTMLElement>("[data-column]")];
    if (lanes.length === 0) return;
    const { x, y } = current.point;
    const distance = (lane: HTMLElement) => {
      const { left, right } = lane.getBoundingClientRect();
      return x < left ? left - x : x > right ? x - right : 0;
    };
    const lane = lanes.reduce((best, next) => (distance(next) < distance(best) ? next : best));
    const column = columns.find(({ key }) => key === lane.dataset.column);
    if (!column) return;
    const minutes = nearestStart(y - current.grip - lane.getBoundingClientRect().top, hours);
    const previous = targetRef.current;
    if (previous?.column.key === column.key && previous.minutes === minutes) return;
    targetRef.current = { appointment: current.appointment, column, minutes };
    setTarget(targetRef.current);
  }, []);

  const activate = useCallback(() => {
    if (!session.current) return;
    session.current.isActive = true;
    latest.current.onStart();
    locate();
  }, [locate]);

  const finish = useCallback((isDropped: boolean) => {
    const current = session.current;
    if (!current) return;
    clearTimeout(current.timer);
    session.current = null;
    if (!current.isActive) return;
    // Le clic qui suit le relâchement ne doit pas ouvrir le détail.
    hasJustDragged.current = true;
    setTimeout(() => {
      hasJustDragged.current = false;
    }, 0);
    const dropped = targetRef.current;
    targetRef.current = null;
    setTarget(null);
    latest.current.onEnd(isDropped ? dropped : null);
  }, []);

  useEffect(() => {
    const move = (event: globalThis.PointerEvent) => {
      const current = session.current;
      if (!current) return;
      current.point = { x: event.clientX, y: event.clientY };
      if (current.isActive) return locate();
      const travelled = Math.hypot(event.clientX - current.origin.x, event.clientY - current.origin.y);
      if (event.pointerType === "touch") {
        if (travelled > TOUCH_TOLERANCE) finish(false);
      } else if (travelled > MOUSE_THRESHOLD) activate();
    };
    const release = () => finish(true);
    const abandon = () => finish(false);
    const escape = (event: KeyboardEvent) => event.key === "Escape" && finish(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", abandon);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", abandon);
      window.removeEventListener("keydown", escape);
      finish(false);
    };
  }, [activate, finish, locate]);

  // Une fois le bloc saisi au doigt, la page ne doit plus défiler sous lui.
  const { scroller } = options;
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const hold = (event: TouchEvent) => {
      if (session.current?.isActive && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchmove", hold, { passive: false });
    return () => element.removeEventListener("touchmove", hold);
  }, [scroller]);

  // Défilement automatique près des bords.
  const isDragging = target !== null;
  useEffect(() => {
    if (!isDragging) return;
    let frame = requestAnimationFrame(function step() {
      const element = scroller.current;
      const point = session.current?.point;
      if (element && point) {
        const { top, bottom } = element.getBoundingClientRect();
        const above = top + latest.current.headerHeight + EDGE - point.y;
        const below = point.y - (bottom - EDGE);
        const speed = above > 0 ? -Math.min(above, EDGE) : below > 0 ? Math.min(below, EDGE) : 0;
        if (speed !== 0) {
          element.scrollBy(0, speed / 4);
          locate();
        }
      }
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isDragging, locate, scroller]);

  const grab = (appointment: AgendaAppointment) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const point = { x: event.clientX, y: event.clientY };
    session.current = {
      appointment,
      grip: event.clientY - event.currentTarget.getBoundingClientRect().top,
      origin: point,
      point,
      isActive: false,
      timer: event.pointerType === "touch" ? setTimeout(activate, TOUCH_DELAY) : undefined,
    };
  };

  return { target, grab, wasDragged: () => hasJustDragged.current };
}

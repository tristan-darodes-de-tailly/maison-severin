"use client";

import { useCallback, useEffect, useState } from "react";
import type { BookingCalendar } from "@/server/booking/calendar";

export type CalendarState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; calendar: BookingCalendar };

/**
 * Charge les créneaux d'une adresse, puis les relit en silence quand la
 * personne revient sur la page : entre-temps, d'autres ont pu réserver.
 */
export function useCalendar(url: string | null) {
  const [result, setResult] = useState<{ url: string; calendar: BookingCalendar | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Réponse ${response.status}`);
        return response.json() as Promise<BookingCalendar>;
      })
      .then((calendar) => setResult({ url, calendar }))
      .catch(() => {
        if (controller.signal.aborted) return;
        // Une relecture qui échoue ne retire pas les créneaux déjà affichés.
        setResult((current) => (current?.url === url && current.calendar ? current : { url, calendar: null }));
      });
    return () => controller.abort();
  }, [url, attempt]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setAttempt((count) => count + 1);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  /** Oublie ce qui est affiché et recharge. */
  const reload = useCallback(() => {
    setResult(null);
    setAttempt((count) => count + 1);
  }, []);

  const isCurrent = result !== null && result.url === url;
  const state: CalendarState = !isCurrent
    ? { status: "loading" }
    : result.calendar
      ? { status: "ready", calendar: result.calendar }
      : { status: "error" };
  return { state, reload };
}

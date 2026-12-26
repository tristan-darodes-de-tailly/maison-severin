"use client";

import { useEffect, useState } from "react";
import type { SalonPlanning } from "@/domain/booking";
import type { LocalDate } from "@/lib/time";

export type DayPlanning =
  | { status: "loading" | "error"; planning: null }
  | { status: "ready"; planning: SalonPlanning };

/** Occupation de l'équipe un jour donné, sans le rendez-vous que l'on déplace. */
export function useDayPlanning(date: LocalDate, ignoredId?: string): DayPlanning & { reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const url = `/api/salon/planning?jour=${date}${ignoredId ? `&sauf=${ignoredId}` : ""}`;
  const [result, setResult] = useState<{ url: string; planning: SalonPlanning | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Réponse ${response.status}`);
        return response.json() as Promise<SalonPlanning>;
      })
      .then((planning) => setResult({ url, planning }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ url, planning: null });
      });
    return () => controller.abort();
  }, [url, attempt]);

  const reload = () => setAttempt((count) => count + 1);
  if (result?.url !== url) return { status: "loading", planning: null, reload };
  if (!result.planning) return { status: "error", planning: null, reload };
  return { status: "ready", planning: result.planning, reload };
}

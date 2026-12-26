"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { agendaHref, agendaRange, readAgendaView, type AgendaView } from "@/lib/agenda-link";
import { loginPathFor } from "@/lib/auth-routes";
import { addDays, MINUTE, type LocalDate } from "@/lib/time";
import type { AgendaData } from "@/server/salon/agenda";

export type DatedView = AgendaView & { date: LocalDate };

export interface AgendaSeed {
  mode: AgendaView["mode"];
  /** Jour affiché quand l'adresse n'en donne pas. */
  landing: LocalDate;
  data: AgendaData;
}

const REFRESH_DELAY = MINUTE;

const keyOf = ({ mode, date }: Pick<DatedView, "mode" | "date">) =>
  `${mode}:${agendaRange(mode, date).from}`;

/** `null` quand la session a expiré. */
async function read({ mode, date }: Pick<DatedView, "mode" | "date">): Promise<AgendaData | null> {
  const query = agendaHref({ mode, date }).split("?")[1];
  const response = await fetch(`/api/salon/agenda?${query}`);
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Réponse ${response.status}`);
  return response.json();
}

/**
 * Agenda de la vue que désigne l'adresse. Le premier jour arrive avec la page ;
 * les suivants se lisent à la demande, sans quitter l'écran des yeux : l'ancien
 * jour reste affiché, estompé, le temps que le nouveau arrive.
 */
export function useAgenda(seed: AgendaSeed, { isPaused }: { isPaused: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const wanted = readAgendaView(params);
  const view: DatedView = { ...wanted, date: wanted.date ?? seed.landing };
  const { mode, date } = view;
  const key = keyOf(view);

  const [known, setKnown] = useState(seed);
  const [cache, setCache] = useState(
    () => new Map([[`${seed.mode}:${seed.data.from}`, seed.data]]),
  );
  const [shownKey, setShownKey] = useState(`${seed.mode}:${seed.data.from}`);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  // Une action a fait relire la page : ses données sont les plus fraîches.
  if (known !== seed) {
    setKnown(seed);
    setCache(new Map(cache).set(`${seed.mode}:${seed.data.from}`, seed.data));
  }
  if (cache.has(key) && shownKey !== key) setShownKey(key);

  const load = useCallback(async (target: Pick<DatedView, "mode" | "date">) => {
    const targetKey = keyOf(target);
    try {
      const data = await read(target);
      if (!data) return router.push(loginPathFor(agendaHref(target)));
      startTransition(() => {
        setCache((current) => new Map(current).set(targetKey, data));
        setFailedKey((current) => (current === targetKey ? null : current));
      });
    } catch {
      startTransition(() => setFailedKey(targetKey));
    }
  }, [router, setCache, setFailedKey]);

  /** Relit la vue et oublie les autres : un déplacement a pu les toucher. */
  const reload = useCallback(async () => {
    try {
      const data = await read({ mode, date });
      if (!data) return router.push(loginPathFor(agendaHref({ mode, date })));
      startTransition(() => setCache(new Map([[keyOf({ mode, date }), data]])));
    } catch {
      // L'affichage précédent reste valable ; la relecture périodique suivra.
    }
  }, [mode, date, router, setCache]);

  const isFirst = useRef(true);
  useEffect(() => {
    // La première vue vient d'arriver avec la page.
    if (isFirst.current) isFirst.current = false;
    else void load({ mode, date });
    // Les vues voisines sont prêtes avant d'être demandées.
    const step = mode === "week" ? 7 : 1;
    const timer = setTimeout(() => {
      void load({ mode, date: addDays(date, step) });
      void load({ mode, date: addDays(date, -step) });
    }, 400);
    return () => clearTimeout(timer);
  }, [mode, date, load]);

  // D'autres réservent pendant que l'agenda reste ouvert à la caisse.
  useEffect(() => {
    if (isPaused) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void load({ mode, date });
    };
    const timer = setInterval(refresh, REFRESH_DELAY);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [mode, date, isPaused, load]);

  const navigate = useCallback((next: DatedView) => {
    startTransition(() => window.history.pushState(null, "", agendaHref(next)));
  }, []);

  const isCurrent = cache.has(key);
  return {
    view,
    navigate,
    /** Données affichées : celles de la vue, ou les précédentes en attendant. */
    data: cache.get(isCurrent ? key : shownKey) ?? seed.data,
    shownMode: (isCurrent ? key : shownKey).split(":")[0] as AgendaView["mode"],
    status: isCurrent ? ("ready" as const) : failedKey === key ? ("error" as const) : ("loading" as const),
    retry: () => load({ mode, date }),
    reload,
  };
}

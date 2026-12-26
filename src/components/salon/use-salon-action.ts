"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import type { ActionFailure, ActionResult } from "@/server/salon/action-result";
import type { DisplacedAppointment } from "@/server/salon/errors";
import { useToast } from "../ui/toast";

interface Outcome<Data> {
  /** Notification de réussite. */
  success?: string;
  description?: string;
  onSuccess?: (data: Data) => void;
}

const OFFLINE: ActionFailure = {
  ok: false,
  message: "Le serveur ne répond pas. Rien n’a été enregistré, réessayez.",
};

/** Appelle une action ; une coupure de réseau devient un refus ordinaire. */
export async function callAction<Data>(
  work: () => Promise<ActionResult<Data>>,
): Promise<ActionResult<Data>> {
  try {
    return await work();
  } catch (error) {
    // Redirection vers la connexion ou l'accès réservé : au routeur de la suivre.
    unstable_rethrow(error);
    return OFFLINE;
  }
}

/**
 * Enregistrement depuis un écran de gestion : attente, notification, erreurs
 * par champ, et confirmation quand des rendez-vous sont touchés.
 */
export function useSalonAction() {
  const notify = useToast();
  const [isPending, startTransition] = useTransition();
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [impact, setImpact] = useState<{
    displaced: DisplacedAppointment[];
    confirm: () => void;
  } | null>(null);

  function run<Data>(
    work: (acceptedIds: string[]) => Promise<ActionResult<Data>>,
    outcome: Outcome<Data> = {},
    acceptedIds: string[] = [],
  ): void {
    startTransition(async () => {
      const result = await callAction(() => work(acceptedIds));
      startTransition(() => {
        if (result.ok) {
          setFailure(null);
          setImpact(null);
          if (outcome.success) {
            notify({ title: outcome.success, description: outcome.description });
          }
          outcome.onSuccess?.(result);
          return;
        }
        if (result.displaced) {
          setFailure(null);
          const { displaced } = result;
          const ids = displaced.map(({ id }) => id);
          setImpact({ displaced, confirm: () => run(work, outcome, ids) });
          return;
        }
        setImpact(null);
        setFailure(result);
        // Une erreur de champ se lit sur place ; les autres, en notification.
        if (!result.errors) notify({ tone: "error", title: result.message });
      });
    });
  }

  return {
    run,
    isPending,
    errors: failure?.errors ?? {},
    /** Refus sans champ précis. */
    message: failure && !failure.errors ? failure.message : null,
    failure,
    impact,
    dismissImpact: () => setImpact(null),
    clear: () => setFailure(null),
  };
}

export type SalonActionState = ReturnType<typeof useSalonAction>;

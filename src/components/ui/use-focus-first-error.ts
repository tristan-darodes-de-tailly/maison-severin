"use client";

import { useEffect, useRef } from "react";

/**
 * Après un envoi refusé, place le curseur sur le premier champ en erreur : le
 * lecteur d'écran lit alors son étiquette et son message.
 */
export function useFocusFirstError(errors: Record<string, string> | undefined) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);
  return form;
}

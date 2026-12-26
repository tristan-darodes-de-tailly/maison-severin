"use client";

import { useEffect } from "react";

/** Active la page hors ligne en production, et la retire en développement. */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      // Facultatif : sans lui, l'application marche à l'identique avec du réseau.
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    } else {
      // Un build de production essayé sur le même port a pu en laisser un.
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((registration) => registration.unregister()));
    }
  }, []);
  return null;
}

"use client";

import { useEffect, useState } from "react";

/**
 * Heure courante, rafraîchie toutes les trente secondes. Part de l'heure du
 * serveur pour que le premier rendu soit identique des deux côtés.
 */
export function useNow(initial: number): number {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

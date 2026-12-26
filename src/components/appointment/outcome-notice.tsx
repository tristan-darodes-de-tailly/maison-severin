"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Alert } from "../ui/alert";

/** Résultat d'une action après redirection : reçoit le focus, donc est annoncé. */
export function OutcomeNotice({ children }: { children: ReactNode }) {
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => notice.current?.focus({ preventScroll: true }), []);
  return (
    <div ref={notice} tabIndex={-1} className="mb-6 rounded-md outline-none">
      <Alert tone="success">{children}</Alert>
    </div>
  );
}

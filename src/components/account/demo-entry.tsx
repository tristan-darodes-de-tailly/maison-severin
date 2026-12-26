"use client";

import { useActionState, type ReactNode } from "react";
import { enterDemo } from "@/server/auth/actions";
import type { DemoProfile } from "@/server/demo/accounts";
import { Alert } from "../ui/alert";
import { SubmitButton } from "../ui/submit-button";

/** Bouton d'un accès de démonstration, et ce qui l'empêche d'aboutir. */
export function DemoEntry({ profile, children }: { profile: DemoProfile; children: ReactNode }) {
  const [{ message }, action] = useActionState(enterDemo, {});
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="profile" value={profile} />
      <SubmitButton size="lg" variant="solid" className="justify-start px-5">
        {children}
      </SubmitButton>
      {message && <Alert tone="error">{message}</Alert>}
    </form>
  );
}

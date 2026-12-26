"use client";

import { useActionState } from "react";
import { signIn, type AccountFormState } from "@/server/auth/actions";
import { Alert } from "../ui/alert";
import { TextField } from "../ui/field";
import { SubmitButton } from "../ui/submit-button";
import { useFocusFirstError } from "../ui/use-focus-first-error";

const INITIAL: AccountFormState = {};

export function SignInForm({ next }: { next: string | null }) {
  const [{ message, errors, values }, action] = useActionState(signIn, INITIAL);
  const form = useFocusFirstError(errors);
  return (
    <form ref={form} action={action} noValidate className="grid gap-5">
      {message && <Alert tone="error">{message}</Alert>}
      {next && <input type="hidden" name="suite" value={next} />}
      <TextField
        label="Courriel"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        defaultValue={values?.email}
        error={errors?.email}
      />
      <TextField
        label="Mot de passe"
        name="password"
        type="password"
        autoComplete="current-password"
        error={errors?.password}
      />
      <SubmitButton size="lg">Se connecter</SubmitButton>
    </form>
  );
}

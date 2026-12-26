"use client";

import { useActionState } from "react";
import { signUp, type AccountFormState } from "@/server/auth/actions";
import { Alert } from "../ui/alert";
import { TextField } from "../ui/field";
import { SubmitButton } from "../ui/submit-button";
import { useFocusFirstError } from "../ui/use-focus-first-error";

const INITIAL: AccountFormState = {};

export function SignUpForm({ next }: { next: string | null }) {
  const [{ message, errors, values }, action] = useActionState(signUp, INITIAL);
  const form = useFocusFirstError(errors);
  return (
    <form ref={form} action={action} noValidate className="grid gap-5">
      {message && <Alert tone="error">{message}</Alert>}
      {next && <input type="hidden" name="suite" value={next} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Prénom"
          name="firstName"
          autoComplete="given-name"
          defaultValue={values?.firstName}
          error={errors?.firstName}
        />
        <TextField
          label="Nom"
          name="lastName"
          autoComplete="family-name"
          defaultValue={values?.lastName}
          error={errors?.lastName}
        />
      </div>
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
        label="Téléphone"
        name="phone"
        type="tel"
        autoComplete="tel"
        optional
        hint="Pour vous prévenir en cas d’imprévu."
        defaultValue={values?.phone}
        error={errors?.phone}
      />
      <TextField
        label="Mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="10 caractères au minimum. Une phrase courte convient très bien."
        error={errors?.password}
      />
      <SubmitButton size="lg">Créer mon compte</SubmitButton>
    </form>
  );
}

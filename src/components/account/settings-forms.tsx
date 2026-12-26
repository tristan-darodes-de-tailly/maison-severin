"use client";

import { useActionState, useId, type ReactNode } from "react";
import {
  saveEmail,
  saveIdentity,
  savePassword,
  type SettingsState,
} from "@/server/account/actions";
import { Alert } from "../ui/alert";
import { TextField } from "../ui/field";
import { SubmitButton } from "../ui/submit-button";
import { useFocusFirstError } from "../ui/use-focus-first-error";

const INITIAL: SettingsState = {};

function SettingsSection({
  title,
  description,
  state: { message, errors, saved },
  action,
  submitLabel,
  children,
}: {
  title: string;
  description?: string;
  state: SettingsState;
  action: (form: FormData) => void;
  submitLabel: string;
  children: ReactNode;
}) {
  const id = useId();
  const form = useFocusFirstError(errors);
  return (
    <section
      aria-labelledby={id}
      className="grid gap-x-12 gap-y-5 border-t border-line py-8 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"
    >
      <div>
        <h2 id={id} className="text-xl font-semibold tracking-tight">
          {title}
        </h2>
        {description && <p className="mt-1 text-muted">{description}</p>}
      </div>
      <form ref={form} action={action} noValidate className="grid gap-5">
        {children}
        {message && <Alert tone="error">{message}</Alert>}
        {/* Toujours présent : une zone créée avec son texte n'est pas annoncée partout. */}
        <div role="status" className="empty:hidden">
          {saved && <Alert tone="success">{saved}</Alert>}
        </div>
        <SubmitButton variant="solid" className="sm:justify-self-start">
          {submitLabel}
        </SubmitButton>
      </form>
    </section>
  );
}

export function IdentityForm({
  account,
}: {
  account: { firstName: string; lastName: string; phone: string };
}) {
  const [state, action] = useActionState(saveIdentity, INITIAL);
  const values = { ...account, ...state.values };
  return (
    <SettingsSection
      title="Vous"
      description="De quoi préremplir vos prochaines réservations."
      state={state}
      action={action}
      submitLabel="Enregistrer"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Prénom"
          name="firstName"
          autoComplete="given-name"
          defaultValue={values.firstName}
          error={state.errors?.firstName}
        />
        <TextField
          label="Nom"
          name="lastName"
          autoComplete="family-name"
          defaultValue={values.lastName}
          error={state.errors?.lastName}
        />
      </div>
      <TextField
        label="Téléphone"
        name="phone"
        type="tel"
        autoComplete="tel"
        optional
        defaultValue={values.phone}
        error={state.errors?.phone}
      />
    </SettingsSection>
  );
}

function CurrentPasswordField({ error }: { error?: string }) {
  return (
    <TextField
      label="Mot de passe actuel"
      name="currentPassword"
      type="password"
      autoComplete="current-password"
      error={error}
    />
  );
}

export function EmailForm({ email }: { email: string }) {
  const [state, action] = useActionState(saveEmail, INITIAL);
  return (
    <SettingsSection
      title="Courriel"
      description="Pour vous connecter et recevoir vos confirmations."
      state={state}
      action={action}
      submitLabel="Changer de courriel"
    >
      <TextField
        label="Courriel"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        defaultValue={state.values?.email ?? email}
        error={state.errors?.email}
      />
      <CurrentPasswordField error={state.errors?.currentPassword} />
    </SettingsSection>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(savePassword, INITIAL);
  return (
    <SettingsSection
      title="Mot de passe"
      description="Le changer déconnecte vos autres appareils."
      state={state}
      action={action}
      submitLabel="Changer de mot de passe"
    >
      <CurrentPasswordField error={state.errors?.currentPassword} />
      <TextField
        label="Nouveau mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="10 caractères au minimum. Une phrase courte convient très bien."
        error={state.errors?.password}
      />
    </SettingsSection>
  );
}

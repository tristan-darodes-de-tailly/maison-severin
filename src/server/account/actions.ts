"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { SESSION_COOKIE } from "@/lib/auth-routes";
import { env } from "@/lib/env";
import { emailAddress, fieldErrors, password, personName, phoneNumber } from "@/lib/validation";
import { requireRole } from "../auth/session";
import { DEMO_ACCOUNTS } from "../demo/accounts";
import { changeCredentials, updateIdentity, type CredentialsResult } from "./service";

export interface SettingsState {
  message?: string;
  errors?: Record<string, string>;
  values?: Record<string, string>;
  /** Confirmation à afficher. */
  saved?: string;
}

const identitySchema = z.object({
  firstName: personName,
  lastName: personName,
  phone: z.union([z.literal("").transform(() => null), phoneNumber]),
});
const currentPassword = z.string().min(1, "Indiquez votre mot de passe actuel.").max(200);
const emailSchema = z.object({ email: emailAddress, currentPassword });
const passwordSchema = z.object({ password, currentPassword });

const read = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function saveIdentity(_: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await requireRole("client");
  const values = {
    firstName: read(form, "firstName"),
    lastName: read(form, "lastName"),
    phone: read(form, "phone"),
  };
  const parsed = identitySchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  await updateIdentity(db(), user.id, parsed.data);
  refresh();
  return { saved: "Coordonnées enregistrées.", values };
}

/** Le compte partagé de la démonstration doit rester ouvert à tous les visiteurs. */
const isSharedAccount = (email: string) =>
  env().DEMO_MODE && Object.values<string>(DEMO_ACCOUNTS).includes(email);
const SHARED_ACCOUNT_MESSAGE =
  "Ce compte est partagé par tous les visiteurs de la démonstration : ses identifiants ne changent pas. Créez le vôtre pour essayer.";

async function applyChange(
  user: { id: string; email: string },
  current: string,
  change: { email: string } | { password: string },
): Promise<CredentialsResult> {
  const sessionToken = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  return changeCredentials(db(), {
    userId: user.id,
    sessionToken,
    currentPassword: current,
    change,
  });
}

function refusal(result: Extract<CredentialsResult, { ok: false }>): SettingsState {
  switch (result.reason) {
    case "wrong_password":
      return { errors: { currentPassword: "Ce n’est pas votre mot de passe actuel." } };
    case "email_taken":
      return { errors: { email: "Un autre compte utilise déjà cette adresse." } };
    case "rate_limited":
      return { message: `Trop de tentatives. Réessayez dans ${result.retryAfterMinutes} min.` };
  }
}

export async function saveEmail(_: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await requireRole("client");
  const values = { email: read(form, "email") };
  if (isSharedAccount(user.email)) return { message: SHARED_ACCOUNT_MESSAGE };
  const parsed = emailSchema.safeParse({
    ...values,
    currentPassword: read(form, "currentPassword"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const { email } = parsed.data;
  const result = await applyChange(user, parsed.data.currentPassword, { email });
  if (!result.ok) return { ...refusal(result), values };
  refresh();
  return { saved: "Courriel enregistré. Il sert aussi à vous connecter.", values: { email } };
}

export async function savePassword(_: SettingsState, form: FormData): Promise<SettingsState> {
  const user = await requireRole("client");
  if (isSharedAccount(user.email)) return { message: SHARED_ACCOUNT_MESSAGE };
  const parsed = passwordSchema.safeParse({
    password: read(form, "password"),
    currentPassword: read(form, "currentPassword"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = await applyChange(user, parsed.data.currentPassword, {
    password: parsed.data.password,
  });
  if (!result.ok) return refusal(result);
  return { saved: "Mot de passe changé. Vos autres appareils sont déconnectés." };
}

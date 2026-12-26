"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { homePathFor, safeNextPath } from "@/lib/auth-routes";
import { env } from "@/lib/env";
import {
  emailAddress,
  fieldErrors,
  password,
  personName,
  phoneNumber,
} from "@/lib/validation";
import { DEMO_ACCOUNTS } from "../demo/accounts";
import { consumeRateLimit, RATE_LIMITS } from "../security/rate-limit";
import { authenticate, registerClient, type AuthResult } from "./accounts";
import { clientAddress, endSession, startSession } from "./session";

/** État d'un formulaire de compte, lu par `useActionState`. */
export interface AccountFormState {
  /** Erreur générale, au-dessus du formulaire. */
  message?: string;
  /** Erreurs par champ. */
  errors?: Record<string, string>;
  /** Saisie à remettre dans les champs, sans le mot de passe. */
  values?: Record<string, string>;
}

const loginSchema = z.object({
  email: emailAddress,
  password: z.string().min(1, "Indiquez votre mot de passe.").max(200, "Mot de passe trop long."),
});

const signUpSchema = z.object({
  firstName: personName,
  lastName: personName,
  email: emailAddress,
  phone: z.union([z.literal("").transform(() => null), phoneNumber]),
  password,
});

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

function messageFor(result: Extract<AuthResult, { ok: false }>): string {
  switch (result.reason) {
    case "invalid_credentials":
      return "Courriel ou mot de passe incorrect.";
    case "email_taken":
      return "Un compte existe déjà avec cette adresse. Connectez-vous.";
    case "rate_limited":
      return `Trop de tentatives. Réessayez dans ${result.retryAfterMinutes} min.`;
  }
}

export async function signIn(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  const values = { email: text(form, "email") };
  const parsed = loginSchema.safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await authenticate(db(), { ...parsed.data, address: await clientAddress() });
  if (!result.ok) return { message: messageFor(result), values };

  await startSession(result.userId);
  redirect(safeNextPath(form.get("suite")) ?? homePathFor(result.role));
}

export async function signUp(_: AccountFormState, form: FormData): Promise<AccountFormState> {
  const values = {
    firstName: text(form, "firstName"),
    lastName: text(form, "lastName"),
    email: text(form, "email"),
    phone: text(form, "phone"),
  };
  const parsed = signUpSchema.safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await registerClient(db(), { ...parsed.data, address: await clientAddress() });
  if (!result.ok) return { message: messageFor(result), values };

  await startSession(result.userId);
  redirect(safeNextPath(form.get("suite")) ?? homePathFor(result.role));
}

/** Accès en un clic, ouvert seulement en mode démonstration. */
export async function enterDemo(form: FormData): Promise<void> {
  if (!env().DEMO_MODE) redirect("/connexion");
  const { allowed } = await consumeRateLimit(db(), RATE_LIMITS.demoLogin, await clientAddress());
  if (!allowed) redirect("/connexion");

  const profile = z.enum(["owner", "staff", "client"]).parse(form.get("profile"));
  const [user] = await db()
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.email, DEMO_ACCOUNTS[profile]));
  if (!user) throw new Error("Compte de démonstration absent. Lancez `npm run db:seed`.");

  await startSession(user.id);
  redirect(homePathFor(user.role));
}

export async function signOut(): Promise<void> {
  await endSession();
}

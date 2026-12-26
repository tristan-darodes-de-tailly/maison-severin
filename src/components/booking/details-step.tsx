"use client";

import { use, type ComponentProps } from "react";
import Link from "next/link";
import { loginPathFor } from "@/lib/auth-routes";
import { bookingHref, formatClock, type BookingDraft } from "@/lib/booking-draft";
import { capitalize, formatDuration, formatLocalDate, formatPhone } from "@/lib/format";
import type { BookingAccount } from "@/server/account/profile";
import { Alert } from "../ui/alert";
import { TextAreaField, TextField } from "../ui/field";
import { useFocusFirstError } from "../ui/use-focus-first-error";
import type { ContactInput } from "./types";

const inlineLink =
  "rounded-sm font-semibold text-ink underline decoration-vermilion decoration-2 underline-offset-4 hover:decoration-ink";

interface DetailsStepProps {
  id: string;
  action: ComponentProps<"form">["action"];
  draft: BookingDraft;
  account: Promise<BookingAccount | null>;
  contact: Partial<ContactInput>;
  onContactChange: (contact: Partial<ContactInput>) => void;
  message?: string;
  errors?: Record<string, string>;
  cancellationLimitMinutes: number;
  isDemo: boolean;
}

/** Coordonnées. Le bouton d'envoi est dans le récapitulatif, relié par `id`. */
export function DetailsStep({
  id,
  action,
  draft,
  account: accountPromise,
  contact,
  onContactChange,
  message,
  errors,
  cancellationLimitMinutes,
  isDemo,
}: DetailsStepProps) {
  const account = use(accountPromise);
  const form = useFocusFirstError(errors);

  const field = (name: keyof ContactInput) => ({
    name,
    value: contact[name] ?? (name === "phone" ? account?.phone && formatPhone(account.phone) : null) ?? "",
    onChange: (event: { target: { value: string } }) =>
      onContactChange({ ...contact, [name]: event.target.value }),
    error: errors?.[name],
  });

  return (
    <form id={id} ref={form} action={action} noValidate className="grid gap-5 pt-6">
      {draft.date && draft.minutes !== null && (
        <p className="border-l-[3px] border-vermilion pl-4 text-lg font-semibold">
          {capitalize(formatLocalDate(draft.date))} à {formatClock(draft.minutes)}
        </p>
      )}
      {message && <Alert tone="error">{message}</Alert>}

      <input type="hidden" name="prestations" value={draft.services.join(",")} />
      <input type="hidden" name="coiffeur" value={draft.stylist ?? ""} />
      <input type="hidden" name="jour" value={draft.date ?? ""} />
      <input
        type="hidden"
        name="heure"
        value={draft.minutes === null ? "" : formatClock(draft.minutes)}
      />

      {account ? (
        <div className="rounded-md bg-canvas px-4 py-3">
          <input type="hidden" name="compte" value="oui" />
          <p className="font-semibold">
            {account.firstName} {account.lastName}
          </p>
          <p className="break-words text-muted">{account.email}</p>
        </div>
      ) : (
        <>
          <p className="text-muted">
            Vous avez un compte&nbsp;?{" "}
            <Link href={loginPathFor(bookingHref(draft))} className={inlineLink}>
              Connectez-vous
            </Link>
          </p>
          {isDemo && (
            <Alert>
              Démonstration&nbsp;: inventez vos coordonnées. Les autres visiteurs peuvent les lire
              dans l’espace salon, et aucun courriel ne part.
            </Alert>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Prénom" autoComplete="given-name" {...field("firstName")} />
            <TextField label="Nom" autoComplete="family-name" {...field("lastName")} />
          </div>
          <TextField
            label="Courriel"
            type="email"
            inputMode="email"
            autoComplete="email"
            hint="Pour recevoir la confirmation et le lien de votre rendez-vous."
            {...field("email")}
          />
        </>
      )}
      <TextField
        label="Téléphone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        hint="Pour vous prévenir en cas d’imprévu, rien d’autre."
        {...field("phone")}
      />
      <TextAreaField
        label="Un mot pour le salon"
        optional
        rows={3}
        maxLength={500}
        {...field("note")}
      />
      <p className="text-sm text-muted">
        Vous pourrez déplacer ou annuler en ligne jusqu’à{" "}
        {formatDuration(cancellationLimitMinutes)} avant. Rien à payer aujourd’hui.
      </p>
    </form>
  );
}

"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import type { TimeOff } from "@/db/schema";
import { formatPhone } from "@/lib/format";
import type { LocalDate } from "@/lib/time";
import type { BookingRulesInput, SalonIdentity } from "@/server/salon/settings";
import { submitIdentity, submitOpeningHours, submitRules } from "@/server/salon/settings-actions";
import { Button } from "../../ui/button";
import { Card, CardTitle } from "../../ui/card";
import { SelectField, TextField } from "../../ui/field";
import { useFocusFirstError } from "../../ui/use-focus-first-error";
import { HoursForm } from "../hours-form";
import { TimeOffPanel } from "../time-off-panel";
import { useSalonAction } from "../use-salon-action";

export function SettingsManager({
  identity,
  rules,
  openingHours,
  closures,
  today,
}: {
  identity: SalonIdentity;
  rules: BookingRulesInput;
  openingHours: { id: string; weekday: number; startMinute: number; endMinute: number }[];
  closures: TimeOff[];
  today: LocalDate;
}) {
  return (
    <div className="grid items-start gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-2">
      <div className="grid gap-5 grid-cols-[minmax(0,1fr)]">
        <Section title="Le salon" description="Affiché sur le site et dans les courriels.">
          <IdentityForm identity={identity} />
        </Section>
        <Section title="Règles de réservation" description="Pour la réservation en ligne. Au salon, vous restez libre.">
          <RulesForm rules={rules} />
        </Section>
      </div>
      <div className="grid gap-5 grid-cols-[minmax(0,1fr)]">
        <Section title="Heures d’ouverture" description="Elles bornent les horaires de toute l’équipe.">
          <HoursForm
            key={openingHours.map(({ id }) => id).join()}
            ranges={openingHours}
            offLabel="Fermé"
            success="Heures d’ouverture enregistrées"
            onSubmit={(ranges, acceptedIds) => submitOpeningHours({ ranges, acceptedIds })}
          />
        </Section>
        <Section title="Fermetures exceptionnelles" description="Jours fériés, travaux, inventaire.">
          <TimeOffPanel stylist={null} entries={closures} today={today} />
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardTitle>{title}</CardTitle>
      <p className="mt-0.5 mb-4 text-sm text-muted">{description}</p>
      {children}
    </Card>
  );
}

/** Suit la saisie d'un formulaire : y a-t-il quelque chose à enregistrer ? */
function useChanges(initial: Record<string, string>) {
  const [isChanged, setIsChanged] = useState(false);
  return {
    isChanged,
    onChange: (event: FormEvent<HTMLFormElement>) => {
      const data = new FormData(event.currentTarget);
      setIsChanged(Object.entries(initial).some(([name, value]) => data.get(name) !== value));
    },
    onSaved: () => setIsChanged(false),
  };
}

function SaveButton({ isPending, isChanged }: { isPending: boolean; isChanged: boolean }) {
  return (
    <Button
      type="submit"
      variant="solid"
      disabled={isPending || !isChanged}
      className="justify-self-start"
    >
      {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
      Enregistrer
    </Button>
  );
}

function IdentityForm({ identity }: { identity: SalonIdentity }) {
  const { run, isPending, errors, failure } = useSalonAction();
  const form = useFocusFirstError(failure?.errors);
  const { isChanged, onChange, onSaved } = useChanges({
    ...identity,
    phone: formatPhone(identity.phone),
  });
  return (
    <form
      ref={form}
      noValidate
      onChange={onChange}
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const read = (name: string) => String(data.get(name));
        run(
          () =>
            submitIdentity({
              name: read("name"),
              phone: read("phone"),
              email: read("email"),
              address: read("address"),
            }),
          {
            success: "Informations enregistrées",
            description: "Le site public est à jour.",
            onSuccess: onSaved,
          },
        );
      }}
    >
      <TextField label="Nom" name="name" defaultValue={identity.name} error={errors.name} />
      <TextField
        label="Téléphone"
        name="phone"
        type="tel"
        defaultValue={formatPhone(identity.phone)}
        error={errors.phone}
      />
      <TextField
        label="Courriel"
        name="email"
        type="email"
        className="sm:col-span-2"
        defaultValue={identity.email}
        error={errors.email}
      />
      <TextField
        label="Adresse"
        name="address"
        className="sm:col-span-2"
        defaultValue={identity.address}
        error={errors.address}
      />
      <SaveButton isPending={isPending} isChanged={isChanged} />
    </form>
  );
}

const HOUR = 60;
const DAY = 24 * HOUR;
/** Durées proposées, en minutes ; une valeur réglée autrement reste proposée. */
const NOTICES = [0, 30, HOUR, 2 * HOUR, 4 * HOUR, 12 * HOUR, DAY, 2 * DAY];
const CANCELLATIONS = [0, 2 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 3 * DAY];
const STEPS = [5, 10, 15, 20, 30, 60] as const;

function formatDelay(minutes: number): string {
  if (minutes < HOUR) return `${minutes} minutes`;
  if (minutes % DAY === 0 && minutes > DAY) return `${minutes / DAY} jours`;
  const hours = (minutes / HOUR).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return `${hours} heure${minutes >= 2 * HOUR ? "s" : ""}`;
}

const withCurrent = (options: number[], current: number) =>
  [...new Set([...options, current])].sort((a, b) => a - b);

function RulesForm({ rules }: { rules: BookingRulesInput }) {
  const { run, isPending, errors, failure } = useSalonAction();
  const form = useFocusFirstError(failure?.errors);
  const { isChanged, onChange, onSaved } = useChanges({
    slotStepMinutes: String(rules.slotStepMinutes),
    minNoticeMinutes: String(rules.minNoticeMinutes),
    horizonDays: String(rules.horizonDays),
    cancellationLimitMinutes: String(rules.cancellationLimitMinutes),
  });
  return (
    <form
      ref={form}
      noValidate
      onChange={onChange}
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const horizon = String(data.get("horizonDays")).trim();
        run(
          () =>
            submitRules({
              slotStepMinutes: Number(data.get("slotStepMinutes")) as (typeof STEPS)[number],
              minNoticeMinutes: Number(data.get("minNoticeMinutes")),
              horizonDays: horizon === "" ? Number.NaN : Number(horizon),
              cancellationLimitMinutes: Number(data.get("cancellationLimitMinutes")),
            }),
          {
            success: "Règles enregistrées",
            description: "Elles valent dès maintenant sur le site.",
            onSuccess: onSaved,
          },
        );
      }}
    >
      <SelectField
        label="Un créneau toutes les"
        name="slotStepMinutes"
        defaultValue={rules.slotStepMinutes}
        error={errors.slotStepMinutes}
      >
        {STEPS.map((step) => (
          <option key={step} value={step}>
            {step} minutes
          </option>
        ))}
      </SelectField>
      <TextField
        label="Agenda ouvert sur (jours)"
        name="horizonDays"
        type="number"
        min={1}
        max={365}
        defaultValue={rules.horizonDays}
        error={errors.horizonDays}
      />
      <SelectField
        label="Réservation en ligne jusqu’à"
        name="minNoticeMinutes"
        defaultValue={rules.minNoticeMinutes}
        error={errors.minNoticeMinutes}
      >
        {withCurrent(NOTICES, rules.minNoticeMinutes).map((minutes) => (
          <option key={minutes} value={minutes}>
            {minutes === 0 ? "La dernière minute" : `${formatDelay(minutes)} avant`}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Annulation en ligne jusqu’à"
        name="cancellationLimitMinutes"
        defaultValue={rules.cancellationLimitMinutes}
        error={errors.cancellationLimitMinutes}
      >
        {withCurrent(CANCELLATIONS, rules.cancellationLimitMinutes).map((minutes) => (
          <option key={minutes} value={minutes}>
            {minutes === 0 ? "L’heure du rendez-vous" : `${formatDelay(minutes)} avant`}
          </option>
        ))}
      </SelectField>
      <SaveButton isPending={isPending} isChanged={isChanged} />
    </form>
  );
}

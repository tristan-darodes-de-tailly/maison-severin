"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { sumServices } from "@/domain/booking";
import { formatClock, MAX_SERVICES } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { capitalize, formatDuration, formatLocalDate, formatPrice } from "@/lib/format";
import type { LocalDate } from "@/lib/time";
import type { AgendaStylist } from "@/server/salon/agenda";
import { submitBooking } from "@/server/salon/agenda-actions";
import type { CustomerSuggestion } from "@/server/salon/customers";
import type { CatalogueCategory } from "@/server/salon/public-data";
import { Button } from "../../ui/button";
import { Dialog, DialogContent } from "../../ui/dialog";
import { FieldError, TextAreaField } from "../../ui/field";
import { SegmentedButtons } from "../../ui/segmented";
import { useSalonAction } from "../use-salon-action";
import { CustomerPicker, type CustomerChoice } from "./customer-picker";
import { judgeSlot, type SlotChoice, type SlotDemand } from "./slot-check";
import { SlotFields } from "./slot-fields";
import { useDayPlanning } from "./use-day-planning";

export interface BookingDraft {
  date: LocalDate;
  stylistId: string | null;
  minutes: number | null;
  customer: CustomerSuggestion | null;
}

/** Rendez-vous pris au téléphone ou sur place, dans l'ordre d'une conversation. */
export function BookingPanel({
  draft,
  catalogue,
  team,
  now,
  today,
  onCreated,
  onClose,
}: {
  draft: BookingDraft;
  catalogue: CatalogueCategory[];
  team: AgendaStylist[];
  now: number;
  today: LocalDate;
  onCreated: (created: { id: string; start: number; name: string }) => void;
  onClose: () => void;
}) {
  const [customer, setCustomer] = useState<CustomerChoice>(
    draft.customer ? { kind: "existing", customer: draft.customer } : { kind: "none" },
  );
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [choice, setChoice] = useState<SlotChoice>({
    date: draft.date < today ? today : draft.date,
    stylistId: draft.stylistId,
    minutes: draft.minutes,
  });
  const [origin, setOrigin] = useState<"phone" | "walk_in">("phone");
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState<Record<string, string>>({});
  const { run, isPending, errors } = useSalonAction();
  const day = useDayPlanning(choice.date);

  const services = catalogue.flatMap((category) => category.services);
  const selected = serviceIds.flatMap((id) => services.find((service) => service.id === id) ?? []);
  const totals = sumServices(selected);
  const demand: SlotDemand = { serviceIds, blockedMinutes: totals.blockedMinutes };
  const { minutes } = choice;
  const verdict =
    day.planning && serviceIds.length > 0 && minutes !== null
      ? judgeSlot(day.planning, demand, { ...choice, minutes }, new Date(now))
      : null;

  // Après un refus, amène à l'écran le premier point à corriger.
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (Object.keys(missing).length === 0 && Object.keys(errors).length === 0) return;
    const first = content.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-refused]");
    first?.scrollIntoView({ block: "center", behavior: "smooth" });
    first?.focus({ preventScroll: true });
  }, [missing, errors]);

  const skills = day.planning?.stylists.find(({ id }) => id === choice.stylistId)?.serviceIds;
  const stylist = team.find(({ id }) => id === choice.stylistId);
  const when = `${capitalize(formatLocalDate(choice.date))}${
    minutes === null ? "" : ` à ${formatClock(minutes)}`
  }${stylist ? `, avec ${stylist.firstName}` : ""}`;

  const submit = () => {
    const gaps = {
      ...(customer.kind === "none" && { customer: "Choisissez un client, ou créez sa fiche." }),
      ...(serviceIds.length === 0 && { services: "Choisissez au moins une prestation." }),
      ...(minutes === null && { slot: "Choisissez une heure." }),
      ...(verdict?.kind === "refused" && { slot: "Cette heure ne convient pas. Choisissez-en une autre." }),
    };
    setMissing(gaps);
    if (Object.keys(gaps).length > 0 || customer.kind === "none" || minutes === null) return;
    const name =
      customer.kind === "existing"
        ? `${customer.customer.firstName} ${customer.customer.lastName}`
        : `${customer.details.firstName} ${customer.details.lastName}`;
    run(
      () =>
        submitBooking({
          customer:
            customer.kind === "existing"
              ? { kind: "existing", customerId: customer.customer.id }
              : { kind: "guest", details: customer.details },
          serviceIds,
          stylistId: choice.stylistId,
          slot: { date: choice.date, minutes },
          origin,
          note,
        }).then((result) => {
          // Quelqu'un a pu prendre la place pendant l'appel : on relit le jour.
          if (!result.ok) day.reload();
          return result;
        }),
      { onSuccess: ({ id, start }) => onCreated({ id, start, name }) },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        placement="side"
        title="Nouveau rendez-vous"
        description={when}
        className="sm:w-[30rem]"
        footer={
          <div className="flex flex-1 items-center justify-between gap-3">
            <p className="leading-tight tabular-nums">
              {selected.length > 0 ? (
                <>
                  <strong className="text-lg font-semibold">{formatPrice(totals.priceCents)}</strong>
                  <span className="block text-sm text-muted">
                    {formatDuration(totals.durationMinutes)}
                    {totals.blockedMinutes > totals.durationMinutes &&
                      `, puis ${totals.blockedMinutes - totals.durationMinutes}\u00a0min de battement`}
                  </span>
                </>
              ) : (
                <span className="text-sm text-muted">Aucune prestation choisie</span>
              )}
            </p>
            <Button onClick={submit} disabled={isPending} aria-busy={isPending}>
              {isPending && <LoaderCircle aria-hidden className="animate-spin" />}
              Enregistrer
            </Button>
          </div>
        }
      >
        <div ref={content} className="grid gap-7">
          <CustomerPicker
            choice={customer}
            onChange={setCustomer}
            errors={{ ...missing, ...errors }}
          />
          <ServicePicker
            catalogue={catalogue}
            stylist={stylist && skills ? { firstName: stylist.firstName, serviceIds: skills } : null}
            selected={serviceIds}
            onChange={setServiceIds}
            error={missing.services ?? errors.serviceIds}
          />
          <section
            aria-label="Horaire"
            tabIndex={-1}
            data-refused={missing.slot && verdict?.kind !== "free" ? true : undefined}
            className="grid scroll-m-4 gap-4 focus:outline-none"
          >
            <SlotFields
              allowAny
              team={team}
              demand={demand}
              durationMinutes={totals.durationMinutes}
              choice={choice}
              onChange={setChoice}
              day={day}
              onRetry={day.reload}
              verdict={verdict}
              now={now}
              today={today}
            />
            {verdict?.kind !== "free" && <FieldError>{missing.slot}</FieldError>}
          </section>
          <section aria-label="Détails" className="grid gap-4">
            <div className="grid justify-items-start gap-1.5">
              <p className="text-sm font-semibold">Pris</p>
              <SegmentedButtons
                label="Origine du rendez-vous"
                options={[
                  {
                    key: "phone",
                    label: "Au téléphone",
                    current: origin === "phone",
                    onSelect: () => setOrigin("phone"),
                  },
                  {
                    key: "walk_in",
                    label: "Sur place",
                    current: origin === "walk_in",
                    onSelect: () => setOrigin("walk_in"),
                  },
                ]}
              />
            </div>
            <TextAreaField
              label="Précision pour ce rendez-vous"
              optional
              rows={2}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.currentTarget.value)}
              error={errors.note}
            />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ServicePicker({
  catalogue,
  stylist,
  selected,
  onChange,
  error,
}: {
  catalogue: CatalogueCategory[];
  /** Coiffeur choisi : ses prestations d'abord, les autres sur demande. */
  stylist: { firstName: string; serviceIds: readonly string[] } | null;
  selected: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}) {
  const id = useId();
  const [showsAll, setShowsAll] = useState(false);
  const isFull = selected.length >= MAX_SERVICES;
  const shown = catalogue
    .map((category) => ({
      ...category,
      services: category.services.filter(
        ({ id: serviceId }) =>
          !stylist || showsAll || stylist.serviceIds.includes(serviceId) || selected.includes(serviceId),
      ),
    }))
    .filter(({ services }) => services.length > 0);
  return (
    <fieldset
      aria-describedby={error ? id : undefined}
      data-refused={error ? true : undefined}
      className="min-w-0"
    >
      <legend className="float-left mb-2 flex h-9 items-center text-sm font-semibold">
        {stylist && !showsAll ? `Prestations de ${stylist.firstName}` : "Prestations"}
      </legend>
      {stylist && (
        <Button size="sm" variant="ghost" className="float-right -mr-2" onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? `Seulement ${stylist.firstName}` : "Tout voir"}
        </Button>
      )}
      <div className="clear-both grid gap-3">
        {shown.map((category) => (
          <div key={category.id} role="group" aria-label={category.name}>
            <p aria-hidden className="mb-1 text-xs text-muted">
              {category.name}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {category.services.map((service) => {
                const isSelected = selected.includes(service.id);
                return (
                  <label
                    key={service.id}
                    title={`${service.name}, ${formatDuration(service.durationMinutes)}, ${formatPrice(service.priceCents)}`}
                    className={cn(
                      "relative inline-flex min-h-9 max-w-full items-center gap-2 rounded-sm px-2.5 py-1 text-sm transition-colors focus-ring-within",
                      isSelected
                        ? "bg-ink font-semibold text-paper"
                        : "ring-1 ring-line-strong ring-inset hover:bg-canvas hover:ring-ink has-disabled:text-muted has-disabled:ring-line",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={!isSelected && isFull}
                      onChange={() =>
                        onChange(
                          isSelected
                            ? selected.filter((other) => other !== service.id)
                            : [...selected, service.id],
                        )
                      }
                      className="absolute inset-0 cursor-pointer appearance-none focus-visible:shadow-none focus-visible:outline-none disabled:cursor-default"
                    />
                    <span className="truncate">{service.name}</span>
                    <span
                      className={cn("shrink-0 tabular-nums", isSelected ? "text-paper/75" : "text-muted")}
                    >
                      {service.durationMinutes}&nbsp;min
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2">
        <FieldError id={id}>{error}</FieldError>
      </div>
    </fieldset>
  );
}

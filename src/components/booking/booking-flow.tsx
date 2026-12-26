"use client";

import {
  startTransition,
  Suspense,
  useActionState,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { sumServices } from "@/domain/booking/totals";
import {
  ANY_STYLIST,
  BOOKING_STEPS,
  bookingHref,
  canPerform,
  readDraft,
  type BookingDraft,
  type BookingStep,
} from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import type { BookingAccount } from "@/server/account/profile";
import { bookAppointment, type BookingFormState } from "@/server/booking/actions";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { viewCalendar } from "./calendar-view";
import { DetailsStep } from "./details-step";
import { SchedulePicker } from "./schedule-picker";
import { ServiceStep } from "./service-step";
import { StepNav } from "./step-nav";
import { StylistStep } from "./stylist-step";
import { SummaryBar, SummaryPanel, type Selection } from "./summary";
import type { ContactInput, FlowCategory, FlowSalon, FlowStylist } from "./types";
import { useCalendar } from "./use-calendar";

const TITLES: Record<BookingStep, string> = {
  prestations: "Vos prestations",
  coiffeur: "Votre coiffeur",
  horaire: "Jour et heure",
  coordonnees: "Vos coordonnées",
};

interface BookingFlowProps {
  catalogue: FlowCategory[];
  team: FlowStylist[];
  salon: FlowSalon;
  account: Promise<BookingAccount | null>;
  isDemo: boolean;
}

/**
 * Parcours de réservation. Tous les choix sont lus dans l'adresse ; seules les
 * coordonnées saisies restent en mémoire, puisqu'un lien se partage.
 */
export function BookingFlow({ catalogue, team, salon, account, isDemo }: BookingFlowProps) {
  // Le routeur relit l'adresse dans une transition ; la version optimiste fait
  // réagir les cases et les boutons au moment même du toucher.
  const [query, setQuery] = useOptimistic(useSearchParams().toString());
  const draft = readDraft(new URLSearchParams(query), team);
  const [contact, setContact] = useState<Partial<ContactInput>>({});
  /** Pourquoi l'horaire choisi a été perdu. */
  const [notice, setNotice] = useState<string | null>(null);
  const formId = useId();

  const services = draft.services.flatMap(
    (slug) => catalogue.flatMap((category) => category.services).find((item) => item.slug === slug) ?? [],
  );
  const { durationMinutes, priceCents } = sumServices(services);
  const stylist = team.find((member) => member.slug === draft.stylist) ?? null;

  const { state: calendar, reload } = useCalendar(
    draft.step === "prestations" ? null : `/api/disponibilites?prestation=${draft.services.join(",")}`,
  );

  // Un lien partagé hier peut désigner une heure prise depuis : on revient alors
  // au choix de l'horaire au lieu d'attendre le refus à la validation.
  const isSlotGone =
    draft.date !== null &&
    draft.minutes !== null &&
    draft.stylist !== null &&
    calendar.status === "ready" &&
    !viewCalendar(calendar.calendar, draft.stylist).some(
      (day) => day.date === draft.date && day.times.includes(draft.minutes!),
    );
  const step = draft.step === "coordonnees" && isSlotGone ? "horaire" : draft.step;
  const minutes = isSlotGone ? null : draft.minutes;
  const shown: BookingDraft = { ...draft, step, minutes };

  const qualified = team.filter((member) => canPerform(member, draft.services));
  const suggestedStylist = qualified.length === 1 ? qualified[0].slug : ANY_STYLIST;
  // Déjà coché à l'écran, mais écrit dans l'adresse seulement en continuant.
  const recap = { ...shown, stylist: shown.stylist ?? (step === "coiffeur" ? suggestedStylist : null) };
  const selection: Selection = {
    services,
    stylist: team.find((member) => member.slug === recap.stylist) ?? null,
    durationMinutes,
    priceCents,
  };

  /** Un choix remplace l'adresse ; un changement d'étape s'ajoute à l'historique. */
  const navigate = (method: "pushState" | "replaceState", changes: Partial<BookingDraft>) =>
    startTransition(() => {
      const href = bookingHref({ ...shown, ...changes });
      setQuery(href.split("?")[1] ?? "");
      window.history[method](null, "", href);
    });
  const choose = (changes: Partial<BookingDraft>) => navigate("replaceState", changes);
  const goTo = (next: BookingStep, changes: Partial<BookingDraft> = {}) =>
    navigate("pushState", { ...changes, step: next });

  const [form, submit, isSubmitting] = useActionState(
    async (previous: BookingFormState, data: FormData) => {
      const result = await bookAppointment(previous, data);
      if (result.unavailable) {
        setNotice(`${result.unavailable} Vos coordonnées sont gardées.`);
        reload();
        choose({ step: "horaire", minutes: null });
      }
      return result;
    },
    {},
  );

  const changeServices = (next: string[]) =>
    choose({
      services: next,
      // La durée change : l'heure choisie ne tient plus forcément.
      minutes: null,
      stylist: stylist && !canPerform(stylist, next) ? null : draft.stylist,
    });

  const next = () => {
    switch (step) {
      case "prestations":
        // Coiffeur déjà connu (lien de l'accueil) : l'étape suivante est l'horaire.
        return goTo(draft.stylist ? "horaire" : "coiffeur");
      case "coiffeur":
        return goTo("horaire", { stylist: draft.stylist ?? suggestedStylist });
      case "horaire":
        return goTo("coordonnees");
    }
  };

  const isLast = step === "coordonnees";
  const canContinue =
    draft.services.length > 0 && (step !== "horaire" || (draft.date !== null && minutes !== null));
  const action = isLast ? (
    <Button key="envoyer" type="submit" form={formId} size="lg" disabled={isSubmitting} aria-busy={isSubmitting}>
      {isSubmitting && <LoaderCircle aria-hidden className="animate-spin" />}
      Confirmer
    </Button>
  ) : (
    <Button key="continuer" size="lg" disabled={!canContinue} onClick={next}>
      Continuer
      <ArrowRight aria-hidden />
    </Button>
  );

  const { direction, heading } = useStepTransition(step);
  const previousStep = BOOKING_STEPS[BOOKING_STEPS.indexOf(step) - 1];

  return (
    <div className="grid gap-x-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0 pb-32 lg:pb-16">
        <StepNav draft={shown} step={step} onNavigate={(target) => goTo(target)} />
        <div
          key={step}
          className={cn(
            direction === "forward" && "animate-step-forward",
            direction === "back" && "animate-step-back",
          )}
        >
          <div className="mt-4 flex min-h-11 items-center gap-2 md:mt-8">
            {previousStep && (
              <Button
                variant="ghost"
                size="icon"
                className="-ml-3"
                aria-label="Étape précédente"
                onClick={() => goTo(previousStep)}
              >
                <ArrowLeft aria-hidden className="size-6!" />
              </Button>
            )}
            <h1 ref={heading} tabIndex={-1} className="font-brand text-title outline-none">
              {TITLES[step]}
            </h1>
          </div>

          {step === "prestations" && (
            <ServiceStep
              catalogue={catalogue}
              team={team}
              stylist={stylist}
              selected={draft.services}
              onChange={changeServices}
              onClearStylist={() => choose({ stylist: null, minutes: null })}
            />
          )}
          {step === "coiffeur" && (
            <StylistStep
              team={team}
              services={draft.services}
              selected={draft.stylist ?? suggestedStylist}
              calendar={calendar}
              onChange={(slug) => choose({ stylist: slug, date: null, minutes: null })}
            />
          )}
          {step === "horaire" && (
            <div className="pt-4">
              {(notice || isSlotGone) && (
                <Alert tone="error" className="mb-4">
                  {notice ?? "Le créneau choisi n’est plus libre. Choisissez une autre heure."}
                </Alert>
              )}
              <SchedulePicker
                calendar={calendar}
                stylist={draft.stylist ?? ANY_STYLIST}
                date={draft.date}
                minutes={minutes}
                salon={salon}
                onRetry={reload}
                onChange={(date, time) => {
                  setNotice(null);
                  choose({ date, minutes: time });
                }}
                alternative={
                  stylist &&
                  qualified.length > 1 && (
                    <Button
                      variant="solid"
                      onClick={() => choose({ stylist: ANY_STYLIST, date: null, minutes: null })}
                    >
                      Voir toute l’équipe
                    </Button>
                  )
                }
              />
            </div>
          )}
          {step === "coordonnees" && (
            <Suspense fallback={<DetailsFallback />}>
              <DetailsStep
                id={formId}
                action={submit}
                draft={shown}
                account={account}
                contact={contact}
                onContactChange={setContact}
                message={form.message}
                errors={form.errors}
                cancellationLimitMinutes={salon.cancellationLimitMinutes}
                isDemo={isDemo}
              />
            </Suspense>
          )}
        </div>
      </div>
      <SummaryPanel draft={recap} selection={selection} action={action} />
      <SummaryBar draft={recap} selection={selection} action={action} />
    </div>
  );
}

/**
 * Sens du mouvement entre deux étapes. À chaque changement, la page remonte et
 * le titre reçoit le focus : un lecteur d'écran annonce la nouvelle étape.
 */
function useStepTransition(step: BookingStep) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [trail, setTrail] = useState<{ step: BookingStep; direction: "forward" | "back" | null }>({
    step,
    direction: null,
  });
  if (trail.step !== step) {
    const isForward = BOOKING_STEPS.indexOf(step) > BOOKING_STEPS.indexOf(trail.step);
    setTrail({ step, direction: isForward ? "forward" : "back" });
  }

  const announced = useRef(step);
  useEffect(() => {
    if (announced.current === step) return;
    announced.current = step;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  return { direction: trail.direction, heading };
}

function DetailsFallback() {
  return (
    <div className="grid gap-5 pt-6">
      <Skeleton className="h-7 w-64" />
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} className="h-18" />
      ))}
    </div>
  );
}

/** Attente du parcours : la place de la première étape. */
export function BookingFlowFallback() {
  return (
    <div role="status" className="grid gap-x-16 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        <span className="sr-only">Chargement…</span>
        <Skeleton className="h-11" />
        <Skeleton className="mt-6 h-10 w-64 md:mt-8 md:h-14" />
        <Skeleton className="mt-6 h-11 w-80 max-w-full" />
        <div className="mt-8 grid gap-3">
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-18" />
          ))}
        </div>
      </div>
      <Skeleton className="h-52 rounded-xl max-lg:hidden" />
    </div>
  );
}

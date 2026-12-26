import type { MouseEvent } from "react";
import { cn } from "@/lib/cn";
import {
  BOOKING_STEPS,
  bookingHref,
  isStepReachable,
  type BookingDraft,
  type BookingStep,
} from "@/lib/booking-draft";

const LABELS: Record<BookingStep, string> = {
  prestations: "Prestations",
  coiffeur: "Coiffeur",
  horaire: "Horaire",
  coordonnees: "Coordonnées",
};

/** Où l'on en est. Les étapes déjà remplies sont des liens. */
export function StepNav({
  draft,
  step: current,
  onNavigate,
}: {
  draft: BookingDraft;
  /** Étape affichée, parfois en retrait de celle de l'adresse. */
  step: BookingStep;
  onNavigate: (step: BookingStep) => void;
}) {
  const currentIndex = BOOKING_STEPS.indexOf(current);

  return (
    <nav aria-label="Étapes de la réservation">
      <ol className="grid grid-cols-[1.2fr_1fr_1fr_1.3fr] gap-1.5 text-xs font-medium sm:gap-3 sm:text-sm">
        {BOOKING_STEPS.map((step, index) => {
          const isCurrent = step === current;
          const isDone = index < currentIndex;
          const className = cn(
            "flex h-11 w-full items-center border-t-[3px] pt-0.5",
            isCurrent
              ? "border-vermilion font-semibold text-ink"
              : isDone
                ? "border-ink text-ink"
                : "border-line text-muted",
          );
          const content = (
            <>
              <span className="sr-only">Étape {index + 1} sur 4 : </span>
              {LABELS[step]}
            </>
          );
          const follow = (event: MouseEvent) => {
            event.preventDefault();
            onNavigate(step);
          };
          return (
            <li key={step}>
              {!isCurrent && isStepReachable(draft, step) ? (
                <a
                  href={bookingHref({ ...draft, step })}
                  onClick={follow}
                  className={cn(className, "underline-offset-4 hover:underline")}
                >
                  {content}
                </a>
              ) : (
                <span aria-current={isCurrent ? "step" : undefined} className={className}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

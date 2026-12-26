import { useId } from "react";
import { ANY_STYLIST, formatClock, stylistsFor } from "@/lib/booking-draft";
import { cn } from "@/lib/cn";
import { formatLocalDateShort } from "@/lib/format";
import { StylistPortrait } from "../brand/stylist-portrait";
import { CombMark } from "../brand/logo";
import { firstFree, viewCalendar } from "./calendar-view";
import type { FlowStylist } from "./types";
import type { CalendarState } from "./use-calendar";

interface StylistStepProps {
  team: FlowStylist[];
  services: string[];
  selected: string | null;
  calendar: CalendarState;
  onChange: (stylist: string) => void;
}

/** Choix du coiffeur, avec son premier créneau libre pour la sélection. */
export function StylistStep({ team, services, selected, calendar, onChange }: StylistStepProps) {
  // Unique dans le document, qui garde masquées les pages déjà visitées.
  const group = useId();
  const qualified = stylistsFor(team, services);
  const others = team.filter((stylist) => !qualified.includes(stylist));

  const options = [
    // Avec un seul coiffeur possible, « sans préférence » n'apporte rien.
    ...(qualified.length > 1
      ? [{ slug: ANY_STYLIST, name: "Sans préférence", detail: "Le premier libre", stylist: null }]
      : []),
    ...qualified.map((stylist) => ({
      slug: stylist.slug,
      name: stylist.firstName,
      detail: stylist.title,
      stylist,
    })),
  ];

  return (
    <fieldset className="pt-6">
      <legend className="sr-only">Avec qui ?</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map(({ slug, name, detail, stylist }) => (
          <label
            key={slug}
            className={cn(
              "grid cursor-pointer grid-cols-[4rem_1fr_auto] items-center gap-4 rounded-lg p-3 ring-1 ring-line transition-shadow duration-150 ring-inset focus-ring-within hover:ring-line-strong",
              slug === ANY_STYLIST && "sm:col-span-2",
              slug === selected && "ring-2 ring-ink hover:ring-ink",
            )}
          >
            {stylist ? (
              <StylistPortrait {...stylist} slug={`choix-${slug}`} className="rounded-md" />
            ) : (
              <span className="grid aspect-10/11 place-items-center rounded-md bg-canvas">
                <CombMark className="h-7 text-ink" />
              </span>
            )}
            <span>
              <span className="block text-lg leading-snug font-semibold">{name}</span>
              <span className="block text-sm text-muted">{detail}</span>
              <NextFree calendar={calendar} stylist={slug} />
            </span>
            <input
              type="radio"
              name={group}
              value={slug}
              checked={slug === selected}
              onChange={() => onChange(slug)}
              className={cn(
                "mr-1 size-6 cursor-pointer appearance-none rounded-full bg-paper ring-1 ring-line-strong transition-shadow ring-inset",
                "checked:ring-[7px] checked:ring-ink focus-visible:shadow-none focus-visible:outline-none",
              )}
            />
          </label>
        ))}
      </div>
      {others.length > 0 && (
        <p className="mt-5 text-sm text-muted">
          {new Intl.ListFormat("fr").format(others.map((stylist) => stylist.firstName))}{" "}
          {others.length > 1 ? "ne réalisent" : "ne réalise"} pas{" "}
          {services.length > 1 ? "toutes les prestations choisies" : "cette prestation"}.
        </p>
      )}
    </fieldset>
  );
}

function NextFree({ calendar, stylist }: { calendar: CalendarState; stylist: string }) {
  if (calendar.status === "error") return null;
  if (calendar.status === "loading") {
    return <span className="mt-1.5 block h-4 w-40 animate-shimmer rounded-sm bg-sunken" />;
  }
  const next = firstFree(viewCalendar(calendar.calendar, stylist));
  return (
    <span className="mt-1 block text-sm font-medium tabular-nums">
      {next
        ? `Dès ${formatLocalDateShort(next.date)} à ${formatClock(next.minutes)}`
        : "Aucun créneau pour l’instant"}
    </span>
  );
}

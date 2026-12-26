import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import { db } from "@/db";
import { cn } from "@/lib/cn";
import { capitalize, formatLocalDate, formatTime } from "@/lib/format";
import { HOUR } from "@/lib/time";
import { getNextOpenDay, type StepState } from "@/server/booking/overview";
import { Skeleton } from "../ui/skeleton";

/**
 * Réglette des disponibilités : un peigne par coiffeur, une dent par pas de
 * l'agenda. Les dents longues et vermillon sont libres. Calculée à chaque
 * visite par le moteur de créneaux ; le reste de la page est prérendu.
 */
export function AvailabilityComb() {
  return (
    <section
      aria-labelledby="disponibilites"
      className="rounded-xl bg-canvas p-5 sm:p-8 lg:px-10 lg:py-9"
    >
      <Suspense fallback={<CombFallback />}>
        <Comb />
      </Suspense>
    </section>
  );
}

const TOOTH: Record<StepState, string> = {
  free: "h-full bg-vermilion",
  busy: "h-[42%] bg-ink/75",
  away: "h-[14%] bg-line-strong/50",
};

async function Comb() {
  await connection();
  const day = await getNextOpenDay(db());
  if (!day) {
    return (
      <p id="disponibilites" className="text-lg font-semibold">
        Aucun créneau libre dans les prochains jours. Appelez-nous, on trouvera une solution.
      </p>
    );
  }

  const present = day.stylists.filter((stylist) =>
    stylist.states.some((state) => state !== "away"),
  );
  const total = present.reduce((sum, stylist) => sum + stylist.slotCount, 0);
  const hours = day.steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => step.getTime() % HOUR === 0);

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
        <h2 id="disponibilites" className="text-xl font-semibold tracking-tight">
          {day.isToday ? "Aujourd’hui" : capitalize(formatLocalDate(day.date))},{" "}
          {total === 1 ? "il reste un créneau" : `${total}\u00a0créneaux libres`}
        </h2>
        <p aria-hidden className="flex items-center gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-4 w-1 rounded-full bg-vermilion" /> libre
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-1 rounded-full bg-ink/75" /> pris
          </span>
        </p>
      </div>

      <ul className="mt-6 grid gap-4 md:gap-0">
        {present.map((stylist, row) => (
          <li key={stylist.slug}>
            <Link
              href={`/reserver?coiffeur=${stylist.slug}`}
              className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 rounded-md md:grid-cols-[6.5rem_1fr_9.5rem] md:py-2.5"
            >
              <span className="text-lg font-semibold">{stylist.firstName}</span>
              <span
                aria-hidden
                className="order-3 col-span-2 flex h-9 items-start gap-[3px] border-t-[3px] border-ink sm:gap-1 lg:gap-[7px] md:order-none md:col-span-1 md:h-11"
              >
                {stylist.states.map((state, index) => (
                  <span
                    key={index}
                    className={cn(
                      "min-w-0 flex-1 origin-top animate-tooth rounded-b-full",
                      TOOTH[state],
                    )}
                    style={{ animationDelay: `${row * 60 + index * 9}ms` }}
                  />
                ))}
              </span>
              <span className="flex items-center justify-end gap-2 tabular-nums">
                {stylist.firstSlot ? (
                  <>
                    <span>
                      dès <strong className="font-semibold">{formatTime(stylist.firstSlot)}</strong>
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="size-5 transition-transform duration-200 group-hover:translate-x-1"
                    />
                  </>
                ) : (
                  <span className="text-muted">complet</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div
        aria-hidden
        className="relative mt-2 h-5 text-xs text-muted tabular-nums md:mr-[11rem] md:ml-[8rem]"
      >
        {hours.map(({ step, index }, position) => (
          <span
            key={index}
            className={cn("absolute -translate-x-1/2 first:translate-x-0", position % 2 === 1 && "max-sm:hidden")}
            style={{ left: `${(index / day.steps.length) * 100}%` }}
          >
            {Number(formatTime(step).slice(0, 2))} h
          </span>
        ))}
      </div>
    </>
  );
}

function CombFallback() {
  return (
    <div>
      <h2 id="disponibilites" className="text-xl font-semibold tracking-tight">
        Recherche des prochains créneaux…
      </h2>
      <div className="mt-6 grid gap-4 md:gap-0">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="py-2.5">
            <Skeleton className="h-11" />
          </div>
        ))}
      </div>
      <div className="mt-2 h-5" />
    </div>
  );
}

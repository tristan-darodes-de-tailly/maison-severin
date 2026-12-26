import { Suspense } from "react";
import { connection } from "next/server";
import { cn } from "@/lib/cn";
import { capitalize, formatMinuteOfDay, weekdayName } from "@/lib/format";
import { toLocal, type Weekday } from "@/lib/time";
import { getSalon } from "@/server/salon/public-data";

type Week = Awaited<ReturnType<typeof getSalon>>["week"];

/** Semaine d'ouverture. Le jour courant est marqué au moment de la visite. */
export async function OpeningWeek() {
  const { week } = await getSalon();
  return (
    <Suspense fallback={<WeekTable week={week} />}>
      <WeekWithToday week={week} />
    </Suspense>
  );
}

async function WeekWithToday({ week }: { week: Week }) {
  await connection();
  return <WeekTable week={week} today={toLocal(new Date()).weekday} />;
}

function WeekTable({ week, today }: { week: Week; today?: Weekday }) {
  return (
    <dl className="border-t-2 border-ink">
      {week.map(({ weekday, ranges }) => (
        <div
          key={weekday}
          className={cn(
            "flex items-baseline justify-between gap-6 border-b border-ink/25 py-3 text-lg",
            weekday === today && "font-bold",
          )}
        >
          <dt>
            {capitalize(weekdayName(weekday))}
            {weekday === today && (
              <span className="ml-3 rounded-sm bg-ink px-2 py-0.5 text-sm font-semibold text-paper">
                aujourd’hui
              </span>
            )}
          </dt>
          <dd className="tabular-nums">
            {ranges.length === 0
              ? "Fermé"
              : ranges
                  .map(
                    ({ startMinute, endMinute }) =>
                      `${formatMinuteOfDay(startMinute)} à ${formatMinuteOfDay(endMinute)}`,
                  )
                  .join(", ")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

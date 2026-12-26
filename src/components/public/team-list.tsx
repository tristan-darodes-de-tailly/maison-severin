import Link from "next/link";
import { weekdayName } from "@/lib/format";
import { getTeam } from "@/server/salon/public-data";
import { StylistPortrait } from "../brand/stylist-portrait";

export async function TeamList() {
  const team = await getTeam();
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
      {team.map((stylist) => (
        <li key={stylist.id} className="grid grid-rows-[auto_1fr_auto] gap-4">
          <StylistPortrait {...stylist} className="rounded-md sm:rounded-lg" />
          <div>
            <h3 className="font-brand text-2xl">{stylist.firstName}</h3>
            <p className="font-medium text-soft">{stylist.title}</p>
            <p className="mt-2 text-sm text-muted sm:text-base">{stylist.bio}</p>
          </div>
          <div className="border-t border-line pt-3 text-sm">
            <p className="text-soft">
              {stylist.weekdays.map((weekday) => `${weekdayName(weekday).slice(0, 3)}.`).join(" ")}
            </p>
            <Link
              href={`/reserver?coiffeur=${stylist.slug}`}
              className="inline-flex min-h-11 items-center rounded-sm font-semibold underline decoration-vermilion decoration-2 underline-offset-4 hover:decoration-ink"
            >
              Réserver avec {stylist.firstName}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

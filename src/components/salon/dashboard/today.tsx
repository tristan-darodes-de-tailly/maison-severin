import Link from "next/link";
import { ArrowRight, ClipboardCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { db } from "@/db";
import { agendaHref } from "@/lib/agenda-link";
import { capitalize, formatLocalDate, formatPrice, formatTime } from "@/lib/format";
import { localDateOf, toLocal } from "@/lib/time";
import {
  getAgenda,
  getLandingDay,
  getUnchecked,
  getUpcoming,
  type AgendaData,
  type UpcomingAppointment,
} from "@/server/salon/agenda";
import { findDisplaced } from "@/server/salon/impact";
import { Button } from "../../ui/button";
import { Card, CardTitle } from "../../ui/card";
import { DayTrack } from "../agenda/day-track";
import { hoursOf, loadOf, workOf, type HourRange } from "../agenda/geometry";

const NBSP = "\u00a0";

/** La journée du salon, en haut du tableau de bord. */
export async function TodaySection() {
  const now = new Date();
  const day = await getLandingDay(db(), now);
  const [data, upcoming, unchecked, displaced] = await Promise.all([
    getAgenda(db(), { from: day, to: day }, now),
    getUpcoming(db(), { limit: 5 }, now),
    getUnchecked(db(), undefined, now),
    findDisplaced(db(), now),
  ]);

  return (
    <>
      <div className="grid gap-3 empty:hidden md:grid-cols-2 [&:not(:empty)]:mb-5">
        {displaced.length > 0 && (
          <Notice
            icon={TriangleAlert}
            href={agendaHref({ date: localDateOf(displaced[0].start), appointment: displaced[0].id })}
            title={`${displaced.length} rendez-vous à replacer`}
          >
            Ils tombent hors des horaires ou pendant un congé.
          </Notice>
        )}
        {unchecked.oldestDay && (
          <Notice
            icon={ClipboardCheck}
            href={agendaHref({ date: unchecked.oldestDay })}
            title={`${unchecked.count} rendez-vous à pointer`}
          >
            Tant qu’ils ne le sont pas, ils manquent au chiffre d’affaires.
          </Notice>
        )}
      </div>
      <div className="grid gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.7fr_1fr]">
        <DayCard data={data} now={now.getTime()} />
        <NextCard upcoming={upcoming} today={data.today} showStylist />
      </div>
    </>
  );
}

function Notice({
  icon: Icon,
  href,
  title,
  children,
}: {
  icon: LucideIcon;
  href: string;
  title: string;
  children: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-start gap-3 rounded-lg bg-vermilion-wash px-5 py-3.5 transition-colors hover:bg-vermilion/20"
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <strong className="block font-semibold">{title}</strong>
        <span className="block text-sm text-soft">{children}</span>
      </span>
      <ArrowRight
        aria-hidden
        className="mt-0.5 size-5 shrink-0 transition-transform group-hover:translate-x-1"
      />
    </Link>
  );
}

function DayCard({ data, now }: { data: AgendaData; now: number }) {
  const live = data.appointments.filter(({ status }) => status !== "cancelled");
  const remaining = live.filter(({ start, status }) => status === "confirmed" && start > now).length;
  const expected = live
    .filter(({ status }) => status !== "no_show")
    .reduce((sum, { totalPriceCents }) => sum + totalPriceCents, 0);
  const isToday = data.from === data.today;
  const hours = hoursOf(data, [data.from]);
  const team = data.stylists.map((stylist) => {
    const column = { key: stylist.id, date: data.from, stylistId: stylist.id };
    return { stylist, column, load: loadOf(data, column), work: workOf(data, column) };
  });
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <CardTitle>
          {isToday ? "Aujourd’hui" : `Salon fermé aujourd’hui, réouverture ${formatLocalDate(data.from)}`}
        </CardTitle>
        <Link
          href={agendaHref({ date: data.from })}
          className="-my-2 inline-block py-2 text-sm font-medium underline decoration-line-strong underline-offset-4 hover:decoration-ink"
        >
          Ouvrir l’agenda
        </Link>
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <span>
          <strong className="text-2xl font-semibold tracking-tight">{live.length}</strong>
          {NBSP}rendez-vous
        </span>
        {isToday && (
          <span className="text-muted">
            <strong className="font-semibold text-ink">{remaining}</strong>
            {NBSP}encore à venir
          </span>
        )}
        <span className="text-muted">
          <strong className="font-semibold text-ink">{formatPrice(expected)}</strong>
          {NBSP}prévus sur la journée
        </span>
      </p>
      <div className="mt-5 grid grid-cols-[4rem_1fr_3rem] gap-x-3 md:grid-cols-[5rem_1fr_4rem]">
        <HourScale hours={hours} />
        <div className="relative col-span-3 grid grid-cols-subgrid gap-y-3 pt-3">
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[3.75rem] left-[4.75rem] md:right-[4.75rem] md:left-[5.75rem]">
            {marksOf(hours).map((minute) => (
              <span
                key={minute}
                className="absolute inset-y-0 w-px bg-line"
                style={{ left: placeOf(minute, hours) }}
              />
            ))}
            {isToday && toLocal(now).minutes > hours.startMinute && toLocal(now).minutes < hours.endMinute && (
              <span
                className="absolute inset-y-0 w-0.5 bg-vermilion"
                style={{ left: placeOf(toLocal(now).minutes, hours) }}
              />
            )}
          </div>
          {team.map(({ stylist, column, load, work }) => (
            <div key={stylist.id} className="col-span-3 grid grid-cols-subgrid items-start">
              <span className="font-medium">{stylist.firstName}</span>
              {work.length > 0 || load.count > 0 ? (
                <DayTrack data={data} column={column} hours={hours} className="h-9" />
              ) : (
                <span className="h-9 text-sm leading-6 text-muted">
                  <span className="relative bg-paper pr-2">Ne travaille pas</span>
                </span>
              )}
              <span className="text-right text-sm leading-6 text-muted tabular-nums">
                {load.count}
                {NBSP}rdv
              </span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

const marksOf = ({ startMinute, endMinute }: HourRange) => {
  const span = endMinute - startMinute;
  const step = span > 8 * 60 ? 120 : 60;
  return Array.from({ length: Math.floor(span / step) + 1 }, (_, index) => startMinute + index * step);
};
const placeOf = (minute: number, { startMinute, endMinute }: HourRange) =>
  `${((minute - startMinute) / (endMinute - startMinute)) * 100}%`;

function HourScale({ hours }: { hours: HourRange }) {
  return (
    <div aria-hidden className="relative col-start-2 h-5 text-xs text-muted tabular-nums">
      {marksOf(hours).map((minute) => (
        <span
          key={minute}
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ left: placeOf(minute, hours) }}
        >
          {minute / 60}
          {NBSP}h
        </span>
      ))}
    </div>
  );
}

/** Le prochain rendez-vous en grand, puis les suivants. */
export function NextCard({
  upcoming: [next, ...rest],
  today,
  showStylist = false,
}: {
  upcoming: UpcomingAppointment[];
  today: string;
  showStylist?: boolean;
}) {
  if (!next) {
    return (
      <Card>
        <CardTitle>Prochain rendez-vous</CardTitle>
        <p className="mt-2 text-muted">Rien à venir pour le moment.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={agendaHref({})}>Ouvrir l’agenda</Link>
        </Button>
      </Card>
    );
  }
  const dayOf = ({ start }: UpcomingAppointment) => localDateOf(start);
  const detail = ({ services, stylistName }: UpcomingAppointment) =>
    showStylist ? `${services}, avec ${stylistName}` : services;
  return (
    <Card className="flex flex-col">
      <CardTitle>Prochain rendez-vous</CardTitle>
      <Link
        href={agendaHref({ date: dayOf(next), appointment: next.id })}
        className="-mx-2 mt-2 block rounded-md px-2 py-1.5 hover:bg-canvas"
      >
        <span className="block text-2xl font-semibold tracking-tight">{formatTime(next.start)}</span>
        {dayOf(next) !== today && (
          <span className="block text-sm text-muted">{capitalize(formatLocalDate(dayOf(next)))}</span>
        )}
        <span className="mt-1 block font-semibold">{next.customerName}</span>
        <span className="block text-sm text-muted">{detail(next)}</span>
        {next.customerNote && (
          <span className="mt-2 block border-l-[3px] border-vermilion pl-3 text-sm">
            {next.customerNote}
          </span>
        )}
      </Link>
      {rest.length > 0 && (
        <ul className="mt-3 border-t border-line pt-2">
          {rest.map((appointment, index) => (
            <li key={appointment.id}>
              {dayOf(appointment) !== dayOf(rest[index - 1] ?? next) && (
                <p className="pt-2 text-sm font-medium text-muted">
                  {capitalize(formatLocalDate(dayOf(appointment)))}
                </p>
              )}
              <Link
                href={agendaHref({ date: dayOf(appointment), appointment: appointment.id })}
                className="-mx-2 flex min-h-10 items-baseline gap-3 rounded-sm px-2 py-1.5 text-sm hover:bg-canvas"
              >
                <span className="font-semibold tabular-nums">{formatTime(appointment.start)}</span>
                <span className="min-w-0 truncate">{appointment.customerName}</span>
                {showStylist && (
                  <span className="ml-auto shrink-0 text-muted">{appointment.stylistName}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

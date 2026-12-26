import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarPlus, Mail, Phone } from "lucide-react";
import { z } from "zod";
import { CustomerNotes } from "@/components/salon/clients/customer-notes";
import { EditCustomer } from "@/components/salon/clients/edit-customer";
import { PageFallback } from "@/components/salon/salon-shell";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { db } from "@/db";
import { agendaHref } from "@/lib/agenda-link";
import { capitalize, formatLongDate, formatPhone, formatPrice, formatShortDate, formatTime } from "@/lib/format";
import { localDateOf } from "@/lib/time";
import { requireStaff } from "@/server/auth/session";
import { getCustomerSheet, type CustomerSheet } from "@/server/salon/customers";

export const metadata: Metadata = { title: "Fiche client" };

export default function CustomerPage(props: PageProps<"/salon/clients/[id]">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Customer {...props} />
    </Suspense>
  );
}

/** « toutes les 6 semaines », « tous les 10 jours ». */
function formatInterval(days: number): string {
  if (days < 14) return days <= 1 ? "Tous les jours" : `Tous les ${days} jours`;
  const weeks = Math.round(days / 7);
  if (weeks <= 9) return `Toutes les ${weeks} semaines`;
  return `Tous les ${Math.round(days / 30)} mois`;
}

async function Customer({ params }: PageProps<"/salon/clients/[id]">) {
  const user = await requireStaff();
  const id = z.uuid().safeParse((await params).id);
  const sheet = id.success ? await getCustomerSheet(db(), id.data) : null;
  if (!sheet) notFound();
  const name = `${sheet.firstName} ${sheet.lastName}`;

  return (
    <>
      <Link
        href="/salon/clients"
        className="-ml-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-sm px-1.5 text-sm font-medium text-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Tous les clients
      </Link>
      <header className="mt-1 mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="mt-0.5 text-muted">
            Fiche ouverte le {formatShortDate(sheet.createdAt)}
            {sheet.userId ? ", avec un compte en ligne" : ", sans compte en ligne"}
          </p>
        </div>
        <Button asChild>
          <Link href={agendaHref({ customer: sheet.id })}>
            <CalendarPlus aria-hidden />
            Prendre un rendez-vous
          </Link>
        </Button>
      </header>

      <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-line ring-1 ring-line lg:flex *:lg:flex-1 max-lg:*:odd:last:col-span-2">
        <Fact label="Visites">
          {sheet.visits}
          {sheet.noShows > 0 && (
            <span className="block text-sm font-normal tracking-normal text-no-show">
              {sheet.noShows} non honoré{sheet.noShows > 1 && "s"}
            </span>
          )}
        </Fact>
        <Fact label="Rythme">
          {sheet.intervalDays === null ? "–" : formatInterval(sheet.intervalDays)}
        </Fact>
        <Fact label="Coiffeur habituel">{sheet.favouriteStylist ?? "–"}</Fact>
        {user.role === "owner" && <Fact label="Total dépensé">{formatPrice(sheet.spentCents)}</Fact>}
      </dl>

      <div className="grid items-start gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[1fr_1.7fr]">
        <div className="grid gap-5 grid-cols-[minmax(0,1fr)]">
          <Card>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Coordonnées</CardTitle>
              <EditCustomer
                customer={{
                  id: sheet.id,
                  firstName: sheet.firstName,
                  lastName: sheet.lastName,
                  phone: sheet.phone,
                  email: sheet.email,
                  hasAccount: sheet.userId !== null,
                }}
              />
            </div>
            <ul className="mt-3 grid gap-1">
              <Contact icon={<Phone aria-hidden />} href={sheet.phone && `tel:${sheet.phone}`}>
                {sheet.phone ? formatPhone(sheet.phone) : "Pas de téléphone"}
              </Contact>
              <Contact icon={<Mail aria-hidden />} href={sheet.email && `mailto:${sheet.email}`}>
                {sheet.email ?? "Pas de courriel"}
              </Contact>
            </ul>
          </Card>
          <Card>
            <CardTitle>Notes</CardTitle>
            <CustomerNotes id={sheet.id} notes={sheet.notes} />
          </Card>
        </div>

        <div className="grid gap-5 grid-cols-[minmax(0,1fr)]">
          <Card>
            <CardTitle>À venir</CardTitle>
            {sheet.upcoming.length === 0 ? (
              <p className="mt-2 text-muted">Aucun rendez-vous prévu.</p>
            ) : (
              <AppointmentList appointments={sheet.upcoming} />
            )}
          </Card>
          <Card>
            <CardTitle>
              Historique
              {sheet.history.length > 0 && (
                <span className="ml-2 font-normal text-muted">{sheet.history.length}</span>
              )}
            </CardTitle>
            {sheet.history.length === 0 ? (
              <p className="mt-2 text-muted">Aucune visite pour le moment.</p>
            ) : (
              <AppointmentList appointments={sheet.history} />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-paper px-5 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tracking-tight">{children}</dd>
    </div>
  );
}

function Contact({
  icon,
  href,
  children,
}: {
  icon: ReactNode;
  href: string | null;
  children: string;
}) {
  const style = "flex min-h-10 items-center gap-3 [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-muted";
  return (
    <li>
      {href ? (
        <a href={href} className={`${style} rounded-sm underline decoration-line-strong underline-offset-4 hover:decoration-ink`}>
          {icon}
          <span className="min-w-0 break-words tabular-nums">{children}</span>
        </a>
      ) : (
        <span className={`${style} text-muted`}>
          {icon}
          {children}
        </span>
      )}
    </li>
  );
}

function AppointmentList({ appointments }: { appointments: CustomerSheet["history"] }) {
  return (
    <ol className="mt-3 divide-y divide-line border-t border-line">
      {appointments.map((appointment) => (
        <li key={appointment.id}>
          <Link
            href={agendaHref({ date: localDateOf(appointment.startsAt), appointment: appointment.id })}
            className="-mx-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-sm px-2 py-3 hover:bg-canvas"
          >
            <span className="font-semibold tabular-nums">
              {capitalize(formatLongDate(appointment.startsAt))}, {formatTime(appointment.startsAt)}
            </span>
            <span className="text-right font-semibold tabular-nums">
              {formatPrice(appointment.totalPriceCents)}
            </span>
            <span className="text-sm text-muted">
              {appointment.lines.map(({ name }) => name).join(", ")}, avec {appointment.stylist.firstName}
            </span>
            <StatusBadge status={appointment.status} className="justify-self-end" />
          </Link>
        </li>
      ))}
    </ol>
  );
}

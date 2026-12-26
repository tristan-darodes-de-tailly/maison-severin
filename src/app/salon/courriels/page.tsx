import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { z } from "zod";
import { EmailFrame } from "@/components/appointment/email-frame";
import { EMAIL_LABEL } from "@/components/appointment/email-labels";
import { PageHeader } from "@/components/salon/page-header";
import { PageFallback } from "@/components/salon/salon-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { SegmentedLinks } from "@/components/ui/segmented";
import { db } from "@/db";
import type { EmailKind } from "@/db/schema";
import { agendaHref } from "@/lib/agenda-link";
import { cn } from "@/lib/cn";
import { capitalize, formatDay, formatShortDate, formatTime } from "@/lib/format";
import { localDateOf } from "@/lib/time";
import { requireStaff } from "@/server/auth/session";
import { findEmail, listEmails } from "@/server/mail/sent-messages";

export const metadata: Metadata = { title: "Courriels" };

/** Valeurs de `?type=`, en français comme le reste des adresses. */
const TYPES: Record<string, EmailKind> = {
  confirmation: "confirmation",
  rappel: "reminder",
  deplacement: "reschedule",
  annulation: "cancellation",
};

interface View {
  type: string | null;
  isScheduled: boolean;
  page: number;
  message: string | null;
}

function hrefFor({ type, isScheduled, page, message }: View): string {
  const params = new URLSearchParams();
  if (isScheduled) params.set("etat", "prevus");
  if (type) params.set("type", type);
  if (page > 1) params.set("page", String(page));
  if (message) params.set("message", message);
  const query = params.toString();
  return query ? `/salon/courriels?${query}` : "/salon/courriels";
}

export default function EmailsPage(props: PageProps<"/salon/courriels">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Emails {...props} />
    </Suspense>
  );
}

async function Emails({ searchParams }: PageProps<"/salon/courriels">) {
  await requireStaff();
  const query = await searchParams;
  const now = new Date();
  const requestedId = z.uuid().safeParse(query.message).data;
  const requested = requestedId ? await findEmail(db(), requestedId) : null;
  const type = typeof query.type === "string" && query.type in TYPES ? query.type : null;
  // Un lien direct vers un rappel encore à venir ouvre le bon onglet.
  const isScheduled =
    query.etat === "prevus" || (!query.etat && !!requested && requested.email.scheduledFor > now);

  const list = await listEmails(
    db(),
    { kind: type ? TYPES[type] : null, isScheduled, page: Number(query.page) || 1 },
    now,
  );
  const selected = requested ?? (list.rows[0] ? await findEmail(db(), list.rows[0].id) : null);
  const view: View = { type, isScheduled, page: list.page, message: null };

  return (
    <>
      <PageHeader
        title="Courriels"
        description="Rédigés et conservés ici. En démonstration, aucun ne part."
      />
      {/* Au téléphone, un message ouvert prend toute la place. */}
      <div className={cn("mb-4 flex flex-wrap gap-3", requested && "max-lg:hidden")}>
        <SegmentedLinks
          label="État"
          scroll={false}
          options={[
            {
              label: "Envoyés",
              href: hrefFor({ ...view, isScheduled: false, page: 1 }),
              current: !isScheduled,
            },
            {
              label: "Prévus",
              href: hrefFor({ ...view, isScheduled: true, page: 1 }),
              current: isScheduled,
            },
          ]}
        />
        <SegmentedLinks
          label="Type de message"
          scroll={false}
          options={[
            { label: "Tous", href: hrefFor({ ...view, type: null, page: 1 }), current: type === null },
            ...Object.entries(TYPES).map(([slug, kind]) => ({
              label: EMAIL_LABEL[kind],
              href: hrefFor({ ...view, type: slug, page: 1 }),
              current: type === slug,
            })),
          ]}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1fr)]">
        <div className={cn(requested && "max-lg:hidden")}>
          {list.rows.length === 0 ? (
            <EmptyState title="Aucun message">
              {isScheduled
                ? "Aucun envoi prévu de ce type."
                : "Les messages de ce type apparaîtront ici dès qu’il y en aura un."}
            </EmptyState>
          ) : (
            <ul className="overflow-hidden rounded-lg bg-paper ring-1 ring-line">
              {list.rows.map((row) => {
                const isOpen = row.id === selected?.email.id;
                return (
                  <li key={row.id} className="border-b border-line last:border-b-0">
                    <Link
                      href={hrefFor({ ...view, message: row.id })}
                      aria-current={isOpen ? "true" : undefined}
                      className={cn(
                        "block border-l-[3px] border-transparent px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-3",
                        isOpen && "lg:border-vermilion lg:bg-canvas",
                      )}
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate font-semibold">{row.recipientName}</span>
                        <span className="shrink-0 text-sm text-muted tabular-nums">
                          {formatShortDate(row.scheduledFor).slice(0, 5)}, {formatTime(row.scheduledFor)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-baseline gap-2 text-sm text-muted">
                        <span className="min-w-0 flex-1 truncate">{row.subject}</span>
                        <span className="shrink-0 font-medium text-soft">
                          {row.status === "discarded" ? "Abandonné" : EMAIL_LABEL[row.kind]}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination
            page={list.page}
            pageCount={list.pageCount}
            hrefFor={(page) => hrefFor({ ...view, page })}
          />
        </div>

        {selected && (
          <Message
            found={selected}
            now={now}
            backHref={hrefFor(view)}
            className={cn(!requested && "max-lg:hidden")}
          />
        )}
      </div>
    </>
  );
}

function Message({
  found: { email, appointment },
  now,
  backHref,
  className,
}: {
  found: NonNullable<Awaited<ReturnType<typeof findEmail>>>;
  now: Date;
  backHref: string;
  className?: string;
}) {
  const isDiscarded = email.status === "discarded";
  return (
    <article
      aria-labelledby="message"
      className={cn("overflow-hidden rounded-lg bg-paper ring-1 ring-line", className)}
    >
      <header className="border-b border-line p-5">
        <Link
          href={backHref}
          className="-ml-1.5 mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-sm px-1.5 text-sm font-medium text-muted lg:hidden"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Tous les courriels
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <h2 id="message" className="min-w-0 flex-1 basis-64 text-lg leading-snug font-semibold">
            {email.subject}
          </h2>
          {appointment && (
            <Button asChild variant="outline" size="sm">
              <Link
                href={agendaHref({ date: localDateOf(appointment.startsAt), appointment: appointment.id })}
              >
                <CalendarDays aria-hidden />
                Voir le rendez-vous
              </Link>
            </Button>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">À</dt>
          <dd className="break-words">
            {email.recipientName}, {email.recipientEmail}
          </dd>
          <dt className="text-muted">{email.scheduledFor > now ? "Prévu" : "Date"}</dt>
          <dd>
            {capitalize(formatDay(email.scheduledFor))} à {formatTime(email.scheduledFor)}
          </dd>
        </dl>
        {isDiscarded && (
          <p className="mt-3 rounded-md bg-sunken px-3 py-2 text-sm">
            Ce rappel ne partira pas : le rendez-vous a été déplacé ou annulé.
          </p>
        )}
      </header>
      <EmailFrame key={email.id} html={email.html} title={email.subject} />
    </article>
  );
}

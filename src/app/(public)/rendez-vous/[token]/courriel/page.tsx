import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmailFrame } from "@/components/appointment/email-frame";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { EmailKind } from "@/db/schema";
import { cn } from "@/lib/cn";
import { env } from "@/lib/env";
import { formatDay, formatTime } from "@/lib/format";
import { getAppointmentByToken } from "@/server/booking/appointment-view";
import { getAppointmentMessages } from "@/server/mail/appointment-messages";

export const metadata: Metadata = {
  title: "Courriel envoyé",
  // L'adresse contient un secret : elle ne doit partir vers aucun autre site.
  referrer: "no-referrer",
};

const KIND_LABEL: Record<EmailKind, string> = {
  confirmation: "Confirmation",
  reminder: "Rappel",
  reschedule: "Déplacement",
  cancellation: "Annulation",
};

export default function EmailPage(props: PageProps<"/rendez-vous/[token]/courriel">) {
  if (!env().DEMO_MODE) notFound();
  return (
    <div className="container-page max-w-3xl py-6 md:py-12">
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <Messages {...props} />
      </Suspense>
    </div>
  );
}

async function Messages({ params, searchParams }: PageProps<"/rendez-vous/[token]/courriel">) {
  const [{ token }, { message: selectedId }] = await Promise.all([params, searchParams]);
  const { appointment, salon } = await getAppointmentByToken(token);
  const messages = await getAppointmentMessages(appointment.id);
  const now = new Date();
  const selected =
    messages.find(({ id }) => id === selectedId) ??
    messages.findLast(({ scheduledFor }) => scheduledFor <= now) ??
    messages.at(-1);

  return (
    <>
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="-ml-3">
          <Link href={`/rendez-vous/${token}`} aria-label="Retour au rendez-vous">
            <ArrowLeft aria-hidden className="size-6!" />
          </Link>
        </Button>
        <h1 className="font-brand text-title">Courriels</h1>
      </div>
      <p className="mt-2 text-muted">
        Démonstration&nbsp;: les messages sont rédigés et enregistrés, aucun n’est envoyé.
      </p>

      {!selected ? (
        <EmptyState title="Aucun courriel" className="mt-6">
          Ce rendez-vous a été pris sans adresse de courriel.
        </EmptyState>
      ) : (
        <>
          {messages.length > 1 && (
            <nav aria-label="Messages de ce rendez-vous" className="mt-5">
              <ul className="flex flex-wrap gap-2">
                {messages.map(({ id, kind }) => (
                  <li key={id}>
                    <Link
                      href={`/rendez-vous/${token}/courriel?message=${id}`}
                      replace
                      scroll={false}
                      aria-current={id === selected.id ? "page" : undefined}
                      className={cn(
                        "flex h-11 items-center rounded-md px-4 font-semibold ring-inset",
                        id === selected.id
                          ? "bg-ink text-paper"
                          : "ring-1 ring-line-strong hover:bg-canvas hover:ring-ink",
                      )}
                    >
                      {KIND_LABEL[kind]}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <article className="mt-5 overflow-hidden border-line-strong max-sm:-mx-5 max-sm:border-y sm:rounded-xl sm:border">
            <header className="border-b border-line p-5">
              <h2 className="text-lg leading-snug font-semibold">{selected.subject}</h2>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">De</dt>
                <dd className="break-words">
                  {salon.name}, {salon.email}
                </dd>
                <dt className="text-muted">À</dt>
                <dd className="break-words">{selected.recipientEmail}</dd>
                <dt className="text-muted">{selected.scheduledFor > now ? "Prévu" : "Date"}</dt>
                <dd>
                  {formatDay(selected.scheduledFor)} à {formatTime(selected.scheduledFor)}
                </dd>
              </dl>
            </header>
            <EmailFrame key={selected.id} html={selected.html} title={selected.subject} />
          </article>
        </>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Agenda } from "@/components/salon/agenda/agenda";
import { AgendaFallback } from "@/components/salon/agenda/agenda-fallback";
import { db } from "@/db";
import { agendaRange, readAgendaView } from "@/lib/agenda-link";
import { requireStaff } from "@/server/auth/session";
import { findAppointmentDay, getAgenda, getLandingDay } from "@/server/salon/agenda";
import { findCustomer } from "@/server/salon/customers";
import { getCatalogue } from "@/server/salon/public-data";
import { z } from "zod";

export const metadata: Metadata = { title: "Agenda" };

export default function AgendaPage(props: PageProps<"/salon/agenda">) {
  return (
    <Suspense fallback={<AgendaFallback />}>
      <LoadedAgenda {...props} />
    </Suspense>
  );
}

const readId = (value: unknown) => z.uuid().safeParse(value).data ?? null;

async function LoadedAgenda({ searchParams }: PageProps<"/salon/agenda">) {
  const user = await requireStaff();
  const query = await searchParams;
  const params = new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])),
  );
  const view = readAgendaView(params);
  const appointmentId = readId(query.rdv);
  const customerId = readId(query.client);

  const [landing, catalogue, customer] = await Promise.all([
    // Un lien vers un rendez-vous suit celui-ci s'il a été déplacé depuis.
    (appointmentId ? findAppointmentDay(db(), appointmentId) : Promise.resolve(null)).then(
      (day) => day ?? view.date ?? getLandingDay(db()),
    ),
    getCatalogue(),
    customerId ? findCustomer(db(), customerId) : null,
  ]);
  const data = await getAgenda(db(), agendaRange(view.mode, landing));

  return (
    <Agenda
      // Un autre lien vers l'agenda (un client, un rendez-vous) repart de zéro.
      key={`${appointmentId}:${customerId}`}
      seed={{ mode: view.mode, landing, data }}
      user={{ isOwner: user.role === "owner", stylistId: user.stylistId }}
      catalogue={catalogue}
      customer={customer}
    />
  );
}

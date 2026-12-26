import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingFlow, BookingFlowFallback } from "@/components/booking/booking-flow";
import { env } from "@/lib/env";
import { getBookingAccount } from "@/server/account/profile";
import { getCatalogue, getSalon, getTeam } from "@/server/salon/public-data";

export const metadata: Metadata = {
  title: "Prendre rendez-vous",
  description: "Choisissez vos prestations, votre coiffeur et votre créneau. Sans compte, en une minute.",
};

export default async function BookingPage() {
  const [catalogue, team, salon] = await Promise.all([getCatalogue(), getTeam(), getSalon()]);
  const services = catalogue.flatMap((category) => category.services);
  const { phone, slotStepMinutes, cancellationLimitMinutes } = salon;
  return (
    <div className="container-page pt-1 md:pt-8">
      <Suspense fallback={<BookingFlowFallback />}>
        <BookingFlow
          catalogue={catalogue}
          team={team.map(({ slug, firstName, title, pattern, serviceIds }) => ({
            slug,
            firstName,
            title,
            pattern,
            services: services.filter(({ id }) => serviceIds.includes(id)).map((service) => service.slug),
          }))}
          salon={{ phone, slotStepMinutes, cancellationLimitMinutes }}
          isDemo={env().DEMO_MODE}
          // Lu en parallèle, attendu seulement à la dernière étape.
          account={getBookingAccount()}
        />
      </Suspense>
    </div>
  );
}

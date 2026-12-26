import Link from "next/link";
import { ArrowRight, Phone } from "lucide-react";
import { AvailabilityComb } from "@/components/public/availability-comb";
import { OpeningWeek } from "@/components/public/opening-week";
import { PriceList } from "@/components/public/price-list";
import { TeamList } from "@/components/public/team-list";
import { Button } from "@/components/ui/button";
import { formatDuration, formatPhone } from "@/lib/format";
import { getSalon } from "@/server/salon/public-data";

export default async function HomePage() {
  const salon = await getSalon();
  return (
    <>
      <section className="container-page pt-10 pb-12 md:pt-14 md:pb-16">
        <h1 className="font-brand text-display">
          Une bonne coupe,
          <br />à l’heure dite.
        </h1>
        <div className="mt-7 grid gap-8 md:mt-8 md:grid-cols-[minmax(0,34rem)_auto] md:items-end md:justify-between">
          <p className="text-lg text-soft md:text-xl">
            Coiffeur et barbier à {salon.address}. Quatre fauteuils, du mardi au samedi. Choisissez
            votre créneau, on s’occupe du reste.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/reserver">
                Prendre rendez-vous
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href={`tel:${salon.phone}`} className="tabular-nums">
                <Phone aria-hidden />
                {formatPhone(salon.phone)}
              </a>
            </Button>
          </div>
        </div>
        <div className="mt-10 md:mt-12">
          <AvailabilityComb />
        </div>
      </section>

      <section id="prestations" className="container-page py-12 md:py-16">
        <h2 className="mb-8 font-brand text-title md:mb-14">Prestations et tarifs</h2>
        <PriceList />
      </section>

      <section id="equipe" className="container-page py-12 md:py-16">
        <h2 className="mb-8 font-brand text-title md:mb-14">
          L’équipe
        </h2>
        <TeamList />
      </section>

      <section id="horaires" className="mt-8 bg-vermilion md:mt-12">
        <div className="container-page grid gap-x-16 gap-y-10 py-16 md:grid-cols-2 md:py-24">
          <div className="flex flex-col items-start gap-6">
            <h2 className="font-brand text-title">Passez nous voir</h2>
            <p className="max-w-[42ch] text-lg">
              {salon.address}. Un empêchement&nbsp;? Déplacez ou annulez votre rendez-vous en ligne
              jusqu’à {formatDuration(salon.cancellationLimitMinutes)} avant, sans avoir à
              téléphoner.
            </p>
            <Button asChild size="lg" variant="solid" className="mt-2">
              <Link href="/reserver">
                Prendre rendez-vous
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <OpeningWeek />
        </div>
      </section>
    </>
  );
}

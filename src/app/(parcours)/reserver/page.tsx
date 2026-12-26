import type { Metadata } from "next";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatPhone } from "@/lib/format";
import { getSalon } from "@/server/salon/public-data";

export const metadata: Metadata = { title: "Prendre rendez-vous" };

export default async function BookingPage() {
  const salon = await getSalon();
  return (
    <div className="container-page max-w-4xl py-10 md:py-16">
      <h1 className="mb-8 font-brand text-title">Prendre rendez-vous</h1>
      <EmptyState
        title="La réservation en ligne ouvre bientôt"
        action={
          <Button asChild size="lg">
            <a href={`tel:${salon.phone}`}>
              <Phone aria-hidden />
              {formatPhone(salon.phone)}
            </a>
          </Button>
        }
      >
        En attendant, appelez-nous&nbsp;: nous trouverons un créneau ensemble.
      </EmptyState>
    </div>
  );
}

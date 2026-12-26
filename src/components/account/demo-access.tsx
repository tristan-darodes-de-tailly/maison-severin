import { CalendarDays, ChartNoAxesColumn, UserRound } from "lucide-react";
import { env } from "@/lib/env";
import { enterDemo } from "@/server/auth/actions";
import { SubmitButton } from "../ui/submit-button";

const ACCESSES = [
  {
    profile: "owner",
    label: "Entrer comme gérant",
    description: "Tout l’espace salon : chiffres, équipe, prestations et réglages.",
    icon: ChartNoAxesColumn,
  },
  {
    profile: "staff",
    label: "Entrer comme coiffeur",
    description: "L’agenda et les clients, sans les chiffres ni les réglages.",
    icon: CalendarDays,
  },
  {
    profile: "client",
    label: "Entrer comme client",
    description: "Un compte avec ses rendez-vous à venir et ses visites passées.",
    icon: UserRound,
  },
] as const;

/** Accès en un clic à l'espace salon et au compte client, absents hors du mode démonstration. */
export function DemoAccess() {
  if (!env().DEMO_MODE) return null;
  return (
    <section aria-labelledby="acces-demo" className="rounded-xl bg-canvas p-6 sm:p-8">
      <h2 id="acces-demo" className="text-xl font-semibold tracking-tight">
        Visiter en un clic
      </h2>
      <p className="mt-1 text-muted">Aucun compte à créer, les données sont fictives.</p>
      <ul className="mt-6 grid gap-6">
        {ACCESSES.map(({ profile, label, description, icon: Icon }) => (
          <li key={profile}>
            <form action={enterDemo} className="grid gap-2">
              <input type="hidden" name="profile" value={profile} />
              <SubmitButton size="lg" variant="solid" className="justify-start px-5">
                <Icon aria-hidden />
                {label}
              </SubmitButton>
              <p className="text-sm text-muted">{description}</p>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

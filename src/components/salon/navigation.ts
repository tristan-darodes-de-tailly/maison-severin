import {
  CalendarDays,
  ChartNoAxesColumn,
  Mail,
  Scissors,
  SlidersHorizontal,
  UserRoundCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@/db/schema";

export interface SalonLink {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Réservé au gérant. La page le revérifie : ceci ne règle que l'affichage. */
  ownerOnly: boolean;
}

/** Ordre du menu. Les premiers liens occupent la barre basse sur téléphone. */
const LINKS: SalonLink[] = [
  { href: "/salon", label: "Activité", icon: ChartNoAxesColumn, ownerOnly: false },
  { href: "/salon/agenda", label: "Agenda", icon: CalendarDays, ownerOnly: false },
  { href: "/salon/clients", label: "Clients", icon: Users, ownerOnly: false },
  { href: "/salon/courriels", label: "Courriels", icon: Mail, ownerOnly: false },
  { href: "/salon/prestations", label: "Prestations", icon: Scissors, ownerOnly: true },
  { href: "/salon/equipe", label: "Équipe", icon: UserRoundCog, ownerOnly: true },
  { href: "/salon/reglages", label: "Réglages", icon: SlidersHorizontal, ownerOnly: true },
];

export function salonLinksFor(role: UserRole): SalonLink[] {
  return LINKS.filter((link) => role === "owner" || !link.ownerOnly);
}

export function isCurrent(link: SalonLink, pathname: string): boolean {
  return link.href === "/salon" ? pathname === "/salon" : pathname.startsWith(link.href);
}

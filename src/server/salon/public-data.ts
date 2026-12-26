/**
 * Données publiques du salon, mises en cache et incluses dans les pages
 * prérendues. Toute écriture qui les concerne doit appeler `updateTag` avec
 * l'étiquette correspondante pour que le changement se voie aussitôt.
 */
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import {
  openingHours,
  serviceCategories,
  services,
  stylists,
  stylistServices,
  workingHours,
} from "@/db/schema";
import type { Weekday } from "@/lib/time";
import { loadSettings } from "../booking/planning";

export const CACHE_TAGS = {
  /** Catégories et prestations. */
  catalogue: "catalogue",
  /** Coiffeurs, horaires de travail et prestations réalisées. */
  team: "equipe",
  /** Réglages et heures d'ouverture. */
  salon: "salon",
} as const;

/** Catégories et prestations actives, dans l'ordre d'affichage. */
export async function getCatalogue() {
  "use cache";
  cacheTag(CACHE_TAGS.catalogue);
  cacheLife("hours");

  const categories = await db().query.serviceCategories.findMany({
    orderBy: [asc(serviceCategories.position), asc(serviceCategories.name)],
    with: {
      services: {
        where: eq(services.active, true),
        orderBy: [asc(services.position), asc(services.name)],
        columns: {
          id: true,
          slug: true,
          name: true,
          description: true,
          durationMinutes: true,
          bufferMinutes: true,
          priceCents: true,
        },
      },
    },
  });
  return categories.filter((category) => category.services.length > 0);
}

export type CatalogueCategory = Awaited<ReturnType<typeof getCatalogue>>[number];
export type CatalogueService = CatalogueCategory["services"][number];

/**
 * Coiffeurs que l'on peut réserver, sans aucune donnée de compte. Un nouveau
 * venu sans horaires ou sans prestations n'est pas encore montré.
 */
export async function getTeam() {
  "use cache";
  cacheTag(CACHE_TAGS.team);
  cacheLife("hours");

  const [team, hours, skills] = await Promise.all([
    db()
      .select({
        id: stylists.id,
        slug: stylists.slug,
        firstName: stylists.firstName,
        title: stylists.title,
        bio: stylists.bio,
        pattern: stylists.pattern,
      })
      .from(stylists)
      .where(eq(stylists.active, true))
      .orderBy(asc(stylists.position)),
    db()
      .selectDistinct({ stylistId: workingHours.stylistId, weekday: workingHours.weekday })
      .from(workingHours)
      .orderBy(asc(workingHours.weekday)),
    db().select().from(stylistServices),
  ]);
  return team
    .map((stylist) => ({
      ...stylist,
      weekdays: hours.filter((row) => row.stylistId === stylist.id).map((row) => row.weekday),
      serviceIds: skills.filter((row) => row.stylistId === stylist.id).map((row) => row.serviceId),
    }))
    .filter(({ weekdays, serviceIds }) => weekdays.length > 0 && serviceIds.length > 0);
}

export type TeamMember = Awaited<ReturnType<typeof getTeam>>[number];

/** Coordonnées, règles de réservation et heures d'ouverture des sept jours. */
export async function getSalon() {
  "use cache";
  cacheTag(CACHE_TAGS.salon);
  cacheLife("hours");

  const [settings, ranges] = await Promise.all([
    loadSettings(db()),
    db()
      .select()
      .from(openingHours)
      .orderBy(asc(openingHours.weekday), asc(openingHours.startMinute)),
  ]);
  const { name, phone, email, address, cancellationLimitMinutes, horizonDays, minNoticeMinutes } =
    settings;
  const { slotStepMinutes } = settings;
  return {
    name,
    phone,
    email,
    address,
    cancellationLimitMinutes,
    horizonDays,
    minNoticeMinutes,
    slotStepMinutes,
    week: ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({
      weekday,
      ranges: ranges
        .filter((range) => range.weekday === weekday)
        .map(({ startMinute, endMinute }) => ({ startMinute, endMinute })),
    })),
  };
}

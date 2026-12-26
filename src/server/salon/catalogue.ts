/** Catalogue : catégories et prestations, y compris désactivées. */
import { asc, count, eq } from "drizzle-orm";
import type { Database, Executor, Transaction } from "@/db";
import {
  appointmentLines,
  serviceCategories,
  services,
  stylists,
  stylistServices,
  type Service,
} from "@/db/schema";
import { slugify } from "@/lib/format";
import { SalonError } from "./errors";
import { changeStaffing, type ChangeOptions } from "./impact";

const unknownService = () => new SalonError("Cette prestation est introuvable.");
const unknownCategory = () => new SalonError("Cette catégorie est introuvable.", "categoryId");

/** Tout le catalogue, avec ce qu'il faut pour savoir ce qui peut être supprimé. */
export async function getFullCatalogue(database: Executor) {
  const [categories, usage, skills] = await Promise.all([
    database.query.serviceCategories.findMany({
      orderBy: [asc(serviceCategories.position), asc(serviceCategories.name)],
      with: { services: { orderBy: [asc(services.position), asc(services.name)] } },
    }),
    database
      .select({ serviceId: appointmentLines.serviceId, bookings: count() })
      .from(appointmentLines)
      .groupBy(appointmentLines.serviceId),
    database.select().from(stylistServices),
  ]);
  return categories.map((category) => ({
    ...category,
    services: category.services.map((service) => ({
      ...service,
      /** Nombre de rendez-vous, passés ou à venir, qui la contiennent. */
      bookings: usage.find((row) => row.serviceId === service.id)?.bookings ?? 0,
      stylistIds: skills.filter((row) => row.serviceId === service.id).map((row) => row.stylistId),
    })),
  }));
}
export type ManagedCategory = Awaited<ReturnType<typeof getFullCatalogue>>[number];
export type ManagedService = ManagedCategory["services"][number];

/** Identifiant d'adresse libre : « coupe », puis « coupe-2 »… */
async function freeSlug(
  transaction: Transaction,
  table: typeof services | typeof serviceCategories,
  name: string,
): Promise<string> {
  const base = slugify(name) || "prestation";
  const taken = new Set(
    (await transaction.select({ slug: table.slug }).from(table)).map(({ slug }) => slug),
  );
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix++;
  return `${base}-${suffix}`;
}

/**
 * Les écritures qui numérotent passent l'une après l'autre : deux ajouts
 * simultanés ne doivent ni partager un rang ni un identifiant d'adresse.
 */
const lockCatalogue = (transaction: Transaction) =>
  transaction
    .select({ id: serviceCategories.id })
    .from(serviceCategories)
    .orderBy(asc(serviceCategories.id))
    .for("update");

export interface ServiceInput {
  /** Absent à la création. */
  id?: string;
  categoryId: string;
  name: string;
  description: string;
  durationMinutes: number;
  bufferMinutes: number;
  priceCents: number;
  /** Coiffeurs qui la réalisent. Sans aucun, elle ne se réserve pas. */
  stylistIds: string[];
}

/**
 * Crée ou modifie une prestation. Les rendez-vous déjà pris gardent leur nom,
 * leur durée et leur prix d'origine.
 */
export function saveService(
  database: Database,
  { id, stylistIds, ...values }: ServiceInput,
  options: ChangeOptions = {},
): Promise<Service> {
  return changeStaffing(database, options, async (transaction) => {
    await lockCatalogue(transaction);
    const [category] = await transaction
      .select()
      .from(serviceCategories)
      .where(eq(serviceCategories.id, values.categoryId));
    if (!category) throw unknownCategory();

    const team = await transaction.select({ id: stylists.id }).from(stylists);
    if (stylistIds.some((stylistId) => !team.some((stylist) => stylist.id === stylistId))) {
      throw new SalonError("Un des coiffeurs n’existe plus. Rechargez la page.");
    }

    const siblings = await transaction
      .select({ id: services.id, position: services.position })
      .from(services)
      .where(eq(services.categoryId, category.id));
    const last = Math.max(-1, ...siblings.map(({ position }) => position)) + 1;

    let saved: Service | undefined;
    if (id) {
      const isSameCategory = siblings.some((sibling) => sibling.id === id);
      [saved] = await transaction
        .update(services)
        .set({ ...values, ...(isSameCategory ? {} : { position: last }) })
        .where(eq(services.id, id))
        .returning();
      if (!saved) throw unknownService();
    } else {
      const slug = await freeSlug(transaction, services, values.name);
      [saved] = await transaction
        .insert(services)
        .values({ ...values, slug, position: last })
        .returning();
    }

    const serviceId = saved.id;
    await transaction.delete(stylistServices).where(eq(stylistServices.serviceId, serviceId));
    if (stylistIds.length > 0) {
      await transaction
        .insert(stylistServices)
        .values(stylistIds.map((stylistId) => ({ stylistId, serviceId })));
    }
    return saved;
  });
}

/** Retire une prestation de la vente, ou l'y remet. */
export async function setServiceActive(
  database: Database,
  { id, active }: { id: string; active: boolean },
): Promise<void> {
  const updated = await database
    .update(services)
    .set({ active })
    .where(eq(services.id, id))
    .returning({ id: services.id });
  if (updated.length === 0) throw unknownService();
}

/** Supprime une prestation qui n'a jamais servi. Sinon, il faut la désactiver. */
export function deleteService(database: Database, id: string): Promise<void> {
  return database.transaction(async (transaction) => {
    // Le verrou fait attendre une réservation qui citerait la prestation.
    const [service] = await transaction
      .select()
      .from(services)
      .where(eq(services.id, id))
      .for("update");
    if (!service) throw unknownService();
    const [used] = await transaction
      .select({ id: appointmentLines.id })
      .from(appointmentLines)
      .where(eq(appointmentLines.serviceId, id))
      .limit(1);
    if (used) {
      throw new SalonError("Cette prestation figure dans des rendez-vous : désactivez-la plutôt.");
    }
    await transaction.delete(services).where(eq(services.id, id));
  });
}

export type Direction = "up" | "down";

/** Échange avec le voisin, puis renumérote pour effacer d'éventuels trous. */
function reorder(ids: string[], id: string, direction: Direction): string[] {
  const from = ids.indexOf(id);
  const to = from + (direction === "up" ? -1 : 1);
  if (from === -1 || to < 0 || to >= ids.length) return ids;
  return ids.with(from, ids[to]).with(to, id);
}

export function moveService(
  database: Database,
  { id, direction }: { id: string; direction: Direction },
): Promise<void> {
  return database.transaction(async (transaction) => {
    await lockCatalogue(transaction);
    const [service] = await transaction.select().from(services).where(eq(services.id, id));
    if (!service) throw unknownService();
    const siblings = await transaction
      .select({ id: services.id })
      .from(services)
      .where(eq(services.categoryId, service.categoryId))
      .orderBy(asc(services.position), asc(services.name));
    for (const [position, next] of reorder(siblings.map((row) => row.id), id, direction).entries()) {
      await transaction.update(services).set({ position }).where(eq(services.id, next));
    }
  });
}

export function saveCategory(
  database: Database,
  { id, ...values }: { id?: string; name: string; description: string },
): Promise<void> {
  return database.transaction(async (transaction) => {
    const categories = await lockCatalogue(transaction);
    if (id) {
      const updated = await transaction
        .update(serviceCategories)
        .set(values)
        .where(eq(serviceCategories.id, id))
        .returning();
      if (updated.length === 0) throw unknownCategory();
      return;
    }
    const slug = await freeSlug(transaction, serviceCategories, values.name);
    await transaction
      .insert(serviceCategories)
      .values({ ...values, slug, position: categories.length });
  });
}

export function moveCategory(
  database: Database,
  { id, direction }: { id: string; direction: Direction },
): Promise<void> {
  return database.transaction(async (transaction) => {
    await lockCatalogue(transaction);
    const all = await transaction
      .select({ id: serviceCategories.id })
      .from(serviceCategories)
      .orderBy(asc(serviceCategories.position), asc(serviceCategories.name));
    for (const [position, next] of reorder(all.map((row) => row.id), id, direction).entries()) {
      await transaction
        .update(serviceCategories)
        .set({ position })
        .where(eq(serviceCategories.id, next));
    }
  });
}

/** Supprime une catégorie vide. */
export function deleteCategory(database: Database, id: string): Promise<void> {
  return database.transaction(async (transaction) => {
    await lockCatalogue(transaction);
    const [used] = await transaction
      .select({ id: services.id })
      .from(services)
      .where(eq(services.categoryId, id))
      .limit(1);
    if (used) throw new SalonError("Déplacez ou supprimez d’abord les prestations de cette catégorie.");
    await transaction.delete(serviceCategories).where(eq(serviceCategories.id, id));
  });
}

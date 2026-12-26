"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { acceptedIds, label, longText, priceInEuros, wholeNumber } from "@/lib/validation";
import { requireOwner } from "../auth/session";
import { attempt, invalid, type ActionResult } from "./action-result";
import {
  deleteCategory,
  deleteService,
  moveCategory,
  moveService,
  saveCategory,
  saveService,
  setServiceActive,
} from "./catalogue";
import { CACHE_TAGS } from "./public-data";

/** Un changement du catalogue se voit aussitôt sur l'accueil et à la réservation. */
function publish<Result extends ActionResult>(result: Result): Result {
  if (result.ok) {
    updateTag(CACHE_TAGS.catalogue);
    updateTag(CACHE_TAGS.team);
    refresh();
  }
  return result;
}

const serviceInput = z.object({
  id: z.uuid().optional(),
  categoryId: z.uuid("Choisissez une catégorie."),
  name: label(80),
  description: longText(160),
  durationMinutes: wholeNumber(5, 480, "minutes"),
  bufferMinutes: wholeNumber(0, 120, "minutes"),
  price: priceInEuros,
  stylistIds: z.array(z.uuid()).max(50),
  acceptedIds,
});

export async function submitService(input: z.input<typeof serviceInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = serviceInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { acceptedIds, price, stylistIds, ...values } = parsed.data;
  return publish(
    await attempt(async () => {
      await saveService(
        db(),
        { ...values, priceCents: price, stylistIds: [...new Set(stylistIds)] },
        { acceptedIds },
      );
    }),
  );
}

const activeInput = z.object({ id: z.uuid(), active: z.boolean() });

export async function toggleService(input: z.input<typeof activeInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = activeInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => setServiceActive(db(), parsed.data)));
}

export async function removeService(id: string): Promise<ActionResult> {
  await requireOwner();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => deleteService(db(), parsed.data)));
}

const moveInput = z.object({ id: z.uuid(), direction: z.enum(["up", "down"]) });

export async function shiftService(input: z.input<typeof moveInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = moveInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => moveService(db(), parsed.data)));
}

const categoryInput = z.object({
  id: z.uuid().optional(),
  name: label(60),
  description: longText(160),
});

export async function submitCategory(input: z.input<typeof categoryInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = categoryInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => saveCategory(db(), parsed.data)));
}

export async function shiftCategory(input: z.input<typeof moveInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = moveInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => moveCategory(db(), parsed.data)));
}

export async function removeCategory(id: string): Promise<ActionResult> {
  await requireOwner();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => deleteCategory(db(), parsed.data)));
}

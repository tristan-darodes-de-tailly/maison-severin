"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  acceptedIds,
  emailAddress,
  label,
  longText,
  period,
  personName,
  weeklyRanges,
} from "@/lib/validation";
import { requireOwner } from "../auth/session";
import { attempt, invalid, type ActionResult } from "./action-result";
import { CACHE_TAGS } from "./public-data";
import {
  addStylist,
  addTimeOff,
  removeTimeOff,
  renewStaffPassword,
  saveSkills,
  saveWorkingHours,
  setStylistActive,
  type StaffCredentials,
} from "./team";

const hoursInput = z.object({ stylistId: z.uuid(), ranges: weeklyRanges, acceptedIds });

export async function submitWorkingHours(
  input: z.input<typeof hoursInput>,
): Promise<ActionResult> {
  await requireOwner();
  const parsed = hoursInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { acceptedIds, ...values } = parsed.data;
  const result = await attempt(() => saveWorkingHours(db(), values, { acceptedIds }));
  if (result.ok) {
    updateTag(CACHE_TAGS.team);
    refresh();
  }
  return result;
}

const timeOffInput = z.object({
  /** `null` : fermeture de tout le salon. */
  stylistId: z.uuid().nullable(),
  kind: z.enum(["vacation", "absence"]),
  period,
  reason: longText(80),
  acceptedIds,
});

/** Congé ou absence d'un coiffeur, fermeture exceptionnelle du salon. */
export async function submitTimeOff(input: z.input<typeof timeOffInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = timeOffInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { acceptedIds, period: range, stylistId, kind, reason } = parsed.data;
  const result = await attempt(async () => {
    await addTimeOff(
      db(),
      { stylistId, kind: stylistId ? kind : "closure", reason: reason || null, ...range },
      { acceptedIds },
    );
  });
  if (result.ok) refresh();
  return result;
}

export async function deleteTimeOff(id: string): Promise<ActionResult> {
  await requireOwner();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return invalid(parsed.error);
  const result = await attempt(() => removeTimeOff(db(), parsed.data));
  if (result.ok) refresh();
  return result;
}

const skillsInput = z.object({
  stylistId: z.uuid(),
  serviceIds: z.array(z.uuid()).max(200),
  acceptedIds,
});

export async function submitSkills(input: z.input<typeof skillsInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = skillsInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { acceptedIds, stylistId, serviceIds } = parsed.data;
  const result = await attempt(() =>
    saveSkills(db(), { stylistId, serviceIds: [...new Set(serviceIds)] }, { acceptedIds }),
  );
  if (result.ok) {
    updateTag(CACHE_TAGS.team);
    refresh();
  }
  return result;
}

const activeInput = z.object({ stylistId: z.uuid(), active: z.boolean(), acceptedIds });

export async function toggleStylist(input: z.input<typeof activeInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = activeInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { acceptedIds, ...values } = parsed.data;
  const result = await attempt(() => setStylistActive(db(), values, { acceptedIds }));
  if (result.ok) {
    updateTag(CACHE_TAGS.team);
    refresh();
  }
  return result;
}

const stylistInput = z.object({
  firstName: personName,
  lastName: personName,
  title: label(60),
  email: emailAddress,
});

/** Ajoute un coiffeur. Son mot de passe n'est rendu qu'ici, une seule fois. */
export async function submitStylist(
  input: z.input<typeof stylistInput>,
): Promise<ActionResult<{ stylistId: string; credentials: StaffCredentials }>> {
  await requireOwner();
  const parsed = stylistInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await attempt(() => addStylist(db(), parsed.data));
  if (result.ok) {
    updateTag(CACHE_TAGS.team);
    refresh();
  }
  return result;
}

/** Donne un nouveau mot de passe à un coiffeur qui a perdu le sien. */
export async function renewPassword(
  stylistId: string,
): Promise<ActionResult<{ credentials: StaffCredentials }>> {
  await requireOwner();
  const parsed = z.uuid().safeParse(stylistId);
  if (!parsed.success) return invalid(parsed.error);
  return attempt(async () => ({ credentials: await renewStaffPassword(db(), parsed.data) }));
}

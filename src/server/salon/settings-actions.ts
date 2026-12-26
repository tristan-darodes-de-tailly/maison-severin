"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  acceptedIds,
  emailAddress,
  label,
  phoneNumber,
  weeklyRanges,
  wholeNumber,
} from "@/lib/validation";
import { requireOwner } from "../auth/session";
import { attempt, invalid, type ActionResult } from "./action-result";
import { CACHE_TAGS } from "./public-data";
import { saveOpeningHours, saveSalonSettings } from "./settings";

function publish<Result extends ActionResult>(result: Result): Result {
  if (result.ok) {
    updateTag(CACHE_TAGS.salon);
    refresh();
  }
  return result;
}

const identityInput = z.object({
  name: label(80),
  phone: phoneNumber,
  email: emailAddress,
  address: label(160),
});

export async function submitIdentity(input: z.input<typeof identityInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = identityInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => saveSalonSettings(db(), parsed.data)));
}

const WEEK = 7 * 24 * 60;
const rulesInput = z.object({
  slotStepMinutes: z.literal([5, 10, 15, 20, 30, 60]),
  minNoticeMinutes: wholeNumber(0, WEEK, "minutes"),
  horizonDays: wholeNumber(1, 365, "jours"),
  cancellationLimitMinutes: wholeNumber(0, WEEK, "minutes"),
});

export async function submitRules(input: z.input<typeof rulesInput>): Promise<ActionResult> {
  await requireOwner();
  const parsed = rulesInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return publish(await attempt(() => saveSalonSettings(db(), parsed.data)));
}

const openingInput = z.object({ ranges: weeklyRanges, acceptedIds });

export async function submitOpeningHours(
  input: z.input<typeof openingInput>,
): Promise<ActionResult> {
  await requireOwner();
  const parsed = openingInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { ranges, acceptedIds } = parsed.data;
  return publish(await attempt(() => saveOpeningHours(db(), ranges, { acceptedIds })));
}

"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { emailAddress, longText, optional, personName, phoneNumber } from "@/lib/validation";
import { requireStaff } from "../auth/session";
import { attempt, invalid, type ActionResult } from "./action-result";
import { saveCustomerDetails, saveCustomerNotes } from "./customers";

const notesInput = z.object({ id: z.uuid(), notes: longText(1000) });

export async function submitNotes(input: z.input<typeof notesInput>): Promise<ActionResult> {
  await requireStaff();
  const parsed = notesInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await attempt(() => saveCustomerNotes(db(), parsed.data));
  if (result.ok) refresh();
  return result;
}

const detailsInput = z.object({
  id: z.uuid(),
  firstName: personName,
  lastName: personName,
  email: optional(emailAddress),
  phone: optional(phoneNumber),
});

export async function submitCustomer(input: z.input<typeof detailsInput>): Promise<ActionResult> {
  await requireStaff();
  const parsed = detailsInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await attempt(() => saveCustomerDetails(db(), parsed.data));
  if (result.ok) refresh();
  return result;
}

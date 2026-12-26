"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  acceptedIds,
  customerDetailsByPhone,
  customerNote,
  emailAddress,
  localDate,
  longText,
  optional,
  period,
  phoneNumber,
  serviceSelection,
} from "@/lib/validation";
import { fromLocal } from "@/lib/time";
import { requireStaff } from "../auth/session";
import type { CurrentUser } from "../auth/sessions";
import {
  cancelAppointment,
  createAppointment,
  rescheduleAppointment,
  setAttendance,
} from "../booking/service";
import { attempt, invalid, type ActionFailure, type ActionResult } from "./action-result";
import { addTimeOff, findTimeOff, removeTimeOff } from "./team";

/** Date et heure du salon, telles que l'écran les choisit. */
const slot = z
  .object({ date: localDate, minutes: z.int().min(0).max(24 * 60 - 1) })
  .transform(({ date, minutes }) => fromLocal(date, minutes));

const bookingInput = z
  .object({
    customer: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("existing"), customerId: z.uuid() }),
      z.object({
        kind: z.literal("guest"),
        details: customerDetailsByPhone.extend({
          email: optional(emailAddress),
          phone: optional(phoneNumber),
        }),
      }),
    ]),
    serviceIds: serviceSelection,
    /** `null` : le premier coiffeur disponible. */
    stylistId: z.uuid().nullable(),
    slot,
    origin: z.enum(["phone", "walk_in"]),
    note: customerNote,
  })
  .superRefine(({ customer, origin }, context) => {
    if (origin === "walk_in" || customer.kind === "existing") return;
    if (customer.details.phone || customer.details.email) return;
    context.addIssue({
      code: "custom",
      path: ["customer", "details", "phone"],
      message: "Notez au moins un téléphone ou un courriel.",
    });
  });
export type BookingInput = z.input<typeof bookingInput>;

/** Rendez-vous pris au téléphone ou sur place. */
export async function submitBooking(
  input: BookingInput,
): Promise<ActionResult<{ id: string; start: number; stylistId: string }>> {
  await requireStaff();
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { slot: startsAt, note, ...values } = parsed.data;
  const result = await attempt(async () => {
    const created = await createAppointment(db(), { ...values, startsAt, customerNote: note });
    return { id: created.id, start: created.startsAt.getTime(), stylistId: created.stylistId };
  });
  if (result.ok) refresh();
  return result;
}

const moveInput = z.object({ id: z.uuid(), stylistId: z.uuid(), slot });

export async function moveAppointment(input: z.input<typeof moveInput>): Promise<ActionResult> {
  await requireStaff();
  const parsed = moveInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { id, stylistId, slot: startsAt } = parsed.data;
  const result = await attempt(async () => {
    await rescheduleAppointment(db(), {
      appointmentId: id,
      stylistId,
      startsAt,
      channel: "salon",
    });
  });
  if (result.ok) refresh();
  return result;
}

const attendanceInput = z.object({
  id: z.uuid(),
  status: z.enum(["confirmed", "completed", "no_show"]),
});

export async function markAttendance(
  input: z.input<typeof attendanceInput>,
): Promise<ActionResult> {
  await requireStaff();
  const parsed = attendanceInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { id, status } = parsed.data;
  const result = await attempt(async () => {
    await setAttendance(db(), { appointmentId: id, status });
  });
  if (result.ok) refresh();
  return result;
}

export async function cancelBySalon(id: string): Promise<ActionResult> {
  await requireStaff();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return invalid(parsed.error);
  const result = await attempt(async () => {
    await cancelAppointment(db(), { appointmentId: parsed.data, channel: "salon" });
  });
  if (result.ok) refresh();
  return result;
}

/* --------------------------------------------------------- Plages bloquées */

/** Un coiffeur ne bloque que sa propre colonne ; le gérant, toutes. */
function refuseOthersColumn(user: CurrentUser, stylistId: string | null): ActionFailure | null {
  if (user.role === "owner" || (stylistId !== null && stylistId === user.stylistId)) return null;
  return { ok: false, message: "Vous ne pouvez bloquer que votre propre agenda." };
}

const blockInput = z.object({
  stylistId: z.uuid("Choisissez un coiffeur."),
  kind: z.enum(["break", "absence"]),
  period,
  reason: longText(80),
  acceptedIds,
});

export async function blockPeriod(input: z.input<typeof blockInput>): Promise<ActionResult> {
  const user = await requireStaff();
  const parsed = blockInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { acceptedIds, period: range, reason, ...values } = parsed.data;
  const refusal = refuseOthersColumn(user, values.stylistId);
  if (refusal) return refusal;

  const result = await attempt(async () => {
    await addTimeOff(db(), { ...values, ...range, reason: reason || null }, { acceptedIds });
  });
  if (result.ok) refresh();
  return result;
}

/** Libère une plage. Congés et fermetures se gèrent dans Équipe et Réglages. */
export async function unblockPeriod(id: string): Promise<ActionResult> {
  const user = await requireStaff();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return invalid(parsed.error);
  const absence = await findTimeOff(db(), parsed.data);
  if (!absence) return { ok: false, message: "Cette plage a déjà été libérée." };
  const refusal = refuseOthersColumn(user, absence.stylistId);
  if (refusal) return refusal;
  if (user.role !== "owner" && absence.kind === "vacation") {
    return { ok: false, message: "Seul le gérant retire un congé." };
  }
  const result = await attempt(() => removeTimeOff(db(), absence.id));
  if (result.ok) refresh();
  return result;
}

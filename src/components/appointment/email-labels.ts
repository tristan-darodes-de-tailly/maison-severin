import type { EmailKind } from "@/db/schema";

export const EMAIL_LABEL: Record<EmailKind, string> = {
  confirmation: "Confirmation",
  reminder: "Rappel",
  reschedule: "Déplacement",
  cancellation: "Annulation",
};

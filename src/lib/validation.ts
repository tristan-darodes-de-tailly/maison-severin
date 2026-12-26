/** Schémas zod partagés par les formulaires, les actions et les services. */
import { z } from "zod";
import { dayBounds, fromLocal, isLocalDate, type Weekday } from "./time";

export const personName = z
  .string()
  .trim()
  .min(1, "Ce champ est obligatoire.")
  .max(80, "80 caractères au maximum.")
  .regex(/^[\p{L}\p{M}'’ .-]+$/u, "Utilisez des lettres, des espaces, des tirets ou des apostrophes.");

export const emailAddress = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Cette adresse est trop longue.")
  .pipe(z.email("Indiquez une adresse complète, comme nom@domaine.fr."));

/** Numéro français ramené à dix chiffres, ou numéro étranger en `+…`. */
export const phoneNumber = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s.\-()]/g, "").replace(/^(\+|00)33(0)?/, "0"))
  .pipe(
    z
      .string()
      .regex(/^(0[1-9]\d{8}|\+[1-9]\d{6,14})$/, "Indiquez un numéro à dix chiffres, comme 06 12 34 56 78."),
  );

export const password = z
  .string()
  .min(10, "10 caractères au minimum.")
  .max(200, "200 caractères au maximum.");

export const localDate = z.string().refine(isLocalDate, "Date invalide.");

export const customerDetails = z.object({
  firstName: personName,
  lastName: personName,
  email: emailAddress,
  phone: phoneNumber,
});
export type CustomerDetails = z.infer<typeof customerDetails>;

/** Une fiche créée au téléphone peut n'avoir que le nom et un moyen de contact. */
export const customerDetailsByPhone = customerDetails.extend({
  email: emailAddress.nullable(),
  phone: phoneNumber.nullable(),
});

export const serviceSelection = z
  .array(z.uuid())
  .min(1, "Choisissez au moins une prestation.")
  .max(6, "Six prestations au maximum par rendez-vous.")
  .refine((ids) => new Set(ids).size === ids.length, "Une prestation est choisie deux fois.");

export const customerNote = z.string().trim().max(500, "500 caractères au maximum.").default("");

/* ------------------------------------------------------------- Espace salon */

/** Une ligne de texte court, sans restriction de caractères. */
export const label = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Ce champ est obligatoire.")
    .max(max, `${max} caractères au maximum.`);

export const longText = (max: number) =>
  z.string().trim().max(max, `${max} caractères au maximum.`).default("");

/** Champ facultatif : une saisie vide vaut `null`. */
export const optional = <Schema extends z.ZodType>(schema: Schema) =>
  z.union([z.literal("").transform(() => null), schema]);

/** « 32,50 » → 3250. */
export const priceInEuros = z
  .string()
  .trim()
  .regex(/^\d{1,5}([.,]\d{1,2})?$/, "Indiquez un prix en euros, comme 32 ou 32,50.")
  .transform((value) => Math.round(Number(value.replace(",", ".")) * 100));

export const wholeNumber = (min: number, max: number, unit: string) =>
  z
    .int(`Indiquez un nombre entier de ${unit}.`)
    .min(min, `Au moins ${min} ${unit}.`)
    .max(max, `Au plus ${max} ${unit}.`);

const minuteOfDay = z.int().min(0).max(24 * 60);

/** Semaine type : des plages ordonnées, qui ne se recouvrent pas. */
export const weeklyRanges = z
  .array(
    z.object({
      weekday: z.int().min(1).max(7).transform((value) => value as Weekday),
      startMinute: minuteOfDay,
      endMinute: minuteOfDay,
    }),
  )
  .max(42)
  .superRefine((ranges, context) => {
    const report = (weekday: number, message: string) =>
      context.addIssue({ code: "custom", path: [`jour-${weekday}`], message });
    for (const [weekday, day] of Map.groupBy(ranges, (range) => range.weekday)) {
      const sorted = day.toSorted((a, b) => a.startMinute - b.startMinute);
      if (sorted.some((range) => range.startMinute >= range.endMinute)) {
        report(weekday, "La fin doit venir après le début.");
      } else if (sorted.some((range, index) => index > 0 && range.startMinute < sorted[index - 1].endMinute)) {
        report(weekday, "Deux plages se recouvrent.");
      }
    }
  });

/**
 * Période saisie à l'heure du salon : journées entières si les heures sont
 * nulles, sinon de la première heure du premier jour à la dernière du dernier.
 */
export const period = z
  .object({
    from: localDate,
    to: localDate,
    start: minuteOfDay.nullable(),
    end: minuteOfDay.nullable(),
  })
  .transform(({ from, to, start, end }, context) => {
    const startsAt = start === null ? dayBounds(from).start : fromLocal(from, start);
    const endsAt = end === null ? dayBounds(to).end : fromLocal(to, end);
    if (startsAt >= endsAt) {
      context.addIssue({ code: "custom", path: ["end"], message: "La fin doit venir après le début." });
      return z.NEVER;
    }
    return { startsAt, endsAt };
  });

/** Rendez-vous vus et acceptés dans la confirmation d'impact. */
export const acceptedIds = z.array(z.uuid()).max(1000).default([]);

/** Premier message d'erreur de chaque champ, prêt à afficher. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path.join(".") || "form";
    errors[field] ??= issue.message;
  }
  return errors;
}

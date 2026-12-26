/** Rédaction des courriels. Fonctions pures : mêmes données, même message. */
import type { EmailKind } from "@/db/schema";
import { capitalize, formatDuration, formatLongDate, formatPhone, formatPrice, formatTime } from "@/lib/format";

export interface EmailContext {
  salon: { name: string; phone: string; address: string };
  customer: { firstName: string };
  stylistName: string;
  startsAt: Date;
  durationMinutes: number;
  totalPriceCents: number;
  serviceNames: string[];
  reference: string;
  manageUrl: string;
  /** Limite d'annulation en ligne, en minutes avant le rendez-vous. */
  cancellationLimitMinutes: number;
  /** Horaire précédent, pour un déplacement. */
  previousStartsAt?: Date;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

const when = (instant: Date) => `${formatLongDate(instant)} à ${formatTime(instant)}`;

interface Wording {
  subject: string;
  title: string;
  intro: string;
  action: string | null;
  outro: string;
}

function wording(kind: EmailKind, context: EmailContext): Wording {
  const { startsAt, stylistName, salon, cancellationLimitMinutes, previousStartsAt } = context;
  const limit = `Vous pouvez le déplacer ou l’annuler en ligne jusqu’à ${formatDuration(cancellationLimitMinutes)} avant.`;
  const phone = formatPhone(salon.phone);

  switch (kind) {
    case "confirmation":
      return {
        subject: `Rendez-vous confirmé, ${when(startsAt)}`,
        title: "C’est noté.",
        intro: `${stylistName} vous attend ${when(startsAt)}.`,
        action: "Gérer mon rendez-vous",
        outro: limit,
      };
    case "reminder":
      return {
        subject: `Rappel : votre rendez-vous ${when(startsAt)}`,
        title: "À très vite.",
        intro: `Petit rappel : ${stylistName} vous attend ${when(startsAt)}.`,
        action: "Voir mon rendez-vous",
        outro: `Un empêchement ? Prévenez-nous au ${phone}, quelqu’un d’autre profitera du créneau.`,
      };
    case "reschedule":
      return {
        subject: `Rendez-vous déplacé, ${when(startsAt)}`,
        title: "Nouvel horaire enregistré.",
        intro: previousStartsAt
          ? `Votre rendez-vous prévu ${when(previousStartsAt)} est déplacé ${when(startsAt)}, avec ${stylistName}.`
          : `Votre rendez-vous a lieu ${when(startsAt)}, avec ${stylistName}.`,
        action: "Gérer mon rendez-vous",
        outro: limit,
      };
    case "cancellation":
      return {
        subject: `Rendez-vous annulé, ${when(startsAt)}`,
        title: "Rendez-vous annulé.",
        intro: `Votre rendez-vous prévu ${when(startsAt)} avec ${stylistName} est annulé. Vous n’avez rien à régler.`,
        action: null,
        outro: `Pour en reprendre un, réservez en ligne ou appelez-nous au ${phone}.`,
      };
  }
}

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
}

export function renderEmail(kind: EmailKind, context: EmailContext): EmailContent {
  const words = wording(kind, context);
  const details: [label: string, value: string][] = [
    ["Date", capitalize(when(context.startsAt))],
    ["Avec", context.stylistName],
    ["Prestations", context.serviceNames.join(", ")],
    ["Durée", formatDuration(context.durationMinutes)],
    ["Prix", formatPrice(context.totalPriceCents)],
    ["Référence", context.reference],
    ["Adresse", `${context.salon.name}, ${context.salon.address}`],
  ];
  const greeting = `Bonjour ${context.customer.firstName},`;

  const text = [
    greeting,
    "",
    words.intro,
    "",
    ...details.map(([label, value]) => `${label} : ${value}`),
    "",
    ...(words.action ? [`${words.action} : ${context.manageUrl}`, ""] : []),
    words.outro,
    "",
    context.salon.name,
  ].join("\n");

  const rows = details
    .map(
      ([label, value]) =>
        `<tr><td style="padding:10px 16px 10px 0;border-top:1px solid #dfe4ea;color:#5a6472;vertical-align:top">${label}</td>` +
        `<td style="padding:10px 0;border-top:1px solid #dfe4ea;font-weight:600">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const button = words.action
    ? `<p style="margin:28px 0 0"><a href="${escapeHtml(context.manageUrl)}" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#ff4a1c;color:#0c0e12;font-weight:700;text-decoration:none">${words.action}</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(words.subject)}</title></head>
<body style="margin:0;padding:32px 16px;background:#f3f5f8;color:#0c0e12;font:16px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
<div style="max-width:560px;margin:0 auto">
<p style="margin:0 0 16px;font-size:18px;font-weight:800;letter-spacing:-0.02em">${escapeHtml(context.salon.name)}</p>
<div style="padding:32px;border-radius:16px;background:#ffffff">
<h1 style="margin:0 0 20px;font-size:28px;line-height:1.15;letter-spacing:-0.03em">${escapeHtml(words.title)}</h1>
<p style="margin:0 0 4px">${escapeHtml(greeting)}</p>
<p style="margin:0 0 24px">${escapeHtml(words.intro)}</p>
<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px">${rows}</table>
${button}
<p style="margin:24px 0 0;color:#5a6472;font-size:14px">${escapeHtml(words.outro)}</p>
</div>
</div>
</body>
</html>`;

  return { subject: words.subject, html, text };
}

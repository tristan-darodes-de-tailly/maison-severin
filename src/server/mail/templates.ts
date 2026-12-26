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
          ? `Votre rendez-vous du ${when(previousStartsAt)} est déplacé au ${when(startsAt)}, avec ${stylistName}.`
          : `Votre rendez-vous a lieu ${when(startsAt)}, avec ${stylistName}.`,
        action: "Gérer mon rendez-vous",
        outro: limit,
      };
    case "cancellation":
      return {
        subject: `Rendez-vous annulé, ${when(startsAt)}`,
        title: "Rendez-vous annulé.",
        intro: `Votre rendez-vous du ${when(startsAt)} avec ${stylistName} est annulé. Vous n’avez rien à régler.`,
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

/* Mise en page en tableaux et styles en ligne : ce que lisent Outlook et Gmail. */

const INK = "#0c0e12";
const MUTED = "#55606e";
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

/** Rangée de dents de peigne, dessinée en cellules : les messageries bloquent les images. */
function comb(color: string, heights: number[], size: { tooth: number; gap: number }): string {
  const teeth = heights
    .map(
      (height, index) =>
        (index > 0 ? `<td width="${size.gap}" style="width:${size.gap}px;font-size:0">&nbsp;</td>` : "") +
        `<td width="${size.tooth}" valign="top" style="width:${size.tooth}px;font-size:0;line-height:0">` +
        `<div style="width:${size.tooth}px;height:${height}px;background:${color};font-size:0;line-height:0">&nbsp;</div></td>`,
    )
    .join("");
  const bar = `<tr><td colspan="${heights.length * 2 - 1}" height="4" style="height:4px;background:${color};font-size:0;line-height:0">&nbsp;</td></tr>`;
  return `<table ${TABLE}>${bar}<tr>${teeth}</tr></table>`;
}

/** Bandeau du jour et de l'heure, repris du billet affiché en ligne. */
function ticket(kind: EmailKind, { startsAt, previousStartsAt }: EmailContext): string {
  const isCancelled = kind === "cancellation";
  const background = isCancelled ? "#e9edf2" : "#ff4a1c";
  const strike = isCancelled ? "text-decoration:line-through;" : "";
  const color = isCancelled ? MUTED : INK;
  const previous =
    kind === "reschedule" && previousStartsAt
      ? `<p style="margin:0 0 14px;font-size:15px;line-height:22px;color:${INK}">Avant&nbsp;: <span style="text-decoration:line-through">${when(previousStartsAt)}</span></p>`
      : "";
  return `<table ${TABLE} width="100%" style="width:100%"><tr><td bgcolor="${background}" style="background:${background};border-radius:12px;padding:22px 24px 24px">
${previous}<p style="margin:0;font-size:18px;line-height:26px;font-weight:600;color:${color};${strike}">${capitalize(formatLongDate(startsAt))}</p>
<p style="margin:4px 0 0;font-size:56px;line-height:58px;font-weight:800;letter-spacing:-1px;color:${color};${strike}">${formatTime(startsAt)}</p>
</td></tr></table>`;
}

const button = (label: string, url: string) =>
  `<table ${TABLE} style="margin:28px 0 0"><tr><td bgcolor="${INK}" style="background:${INK};border-radius:10px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:15px 24px;font-size:17px;line-height:22px;font-weight:700;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;

export function renderEmail(kind: EmailKind, context: EmailContext): EmailContent {
  const words = wording(kind, context);
  const { salon } = context;
  const agendaUrl = `${context.manageUrl}/agenda.ics`;
  const greeting = `Bonjour ${context.customer.firstName},`;
  const details: [label: string, value: string][] = [
    ["Avec", context.stylistName],
    [context.serviceNames.length > 1 ? "Prestations" : "Prestation", context.serviceNames.join(", ")],
    ["Durée", formatDuration(context.durationMinutes)],
    ["Prix", formatPrice(context.totalPriceCents)],
    ["Adresse", `${salon.name}, ${salon.address}`],
    ["Référence", context.reference],
  ];

  const text = [
    greeting,
    "",
    words.intro,
    "",
    ...[["Date", capitalize(when(context.startsAt))], ...details].map(
      ([label, value]) => `${label} : ${value}`,
    ),
    "",
    ...(words.action
      ? [`${words.action} : ${context.manageUrl}`, `Ajouter à mon agenda : ${agendaUrl}`, ""]
      : []),
    words.outro,
    "",
    `${salon.name}, ${formatPhone(salon.phone)}`,
  ].join("\n");

  const rows = details
    .map(
      ([label, value]) =>
        `<tr><td valign="top" style="padding:11px 16px 11px 0;border-bottom:1px solid #dde2e9;font-size:15px;line-height:22px;color:${MUTED}">${label}</td>` +
        `<td valign="top" align="right" style="padding:11px 0;border-bottom:1px solid #dde2e9;font-size:15px;line-height:22px;font-weight:600;color:${INK}">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const actions = words.action
    ? `${button(words.action, context.manageUrl)}
<p style="margin:16px 0 0;font-size:15px;line-height:22px"><a href="${escapeHtml(agendaUrl)}" style="color:${INK};font-weight:600;text-decoration:underline">Ajouter à mon agenda</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<meta name="format-detection" content="telephone=no,date=no,address=no">
<title>${escapeHtml(words.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f5f8;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f3f5f8">${escapeHtml(words.intro)}</div>
<table ${TABLE} width="100%" bgcolor="#f3f5f8" style="width:100%;background:#f3f5f8">
<tr><td align="center" style="padding:28px 12px 36px;${FONT};color:${INK}">
<!--[if mso]><table ${TABLE} width="560"><tr><td><![endif]-->
<table ${TABLE} width="100%" style="width:100%;max-width:560px;text-align:left">
<tr><td style="padding:0 12px 20px">
<table ${TABLE}><tr>
<td valign="middle">${comb("#ff4a1c", [13, 18, 10, 18, 7, 15], { tooth: 3, gap: 2 })}</td>
<td valign="middle" style="padding-left:10px;${FONT};font-size:19px;line-height:24px;font-weight:800;color:${INK}">${escapeHtml(salon.name)}</td>
</tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:16px;padding:28px 24px 30px;${FONT}">
<h1 style="margin:0 0 14px;font-size:28px;line-height:34px;font-weight:800;color:${INK}">${escapeHtml(words.title)}</h1>
<p style="margin:0 0 22px;font-size:16px;line-height:25px;color:#333b47">${escapeHtml(greeting)}<br>${escapeHtml(words.intro)}</p>
${ticket(kind, context)}
<table ${TABLE} width="100%" style="width:100%;margin:10px 0 0">${rows}</table>
${actions}
<p style="margin:24px 0 0;font-size:14px;line-height:22px;color:${MUTED}">${escapeHtml(words.outro)}</p>
</td></tr>
<tr><td style="padding:20px 12px 0;${FONT};font-size:13px;line-height:20px;color:${MUTED}">
${escapeHtml(salon.name)}, ${escapeHtml(salon.address)}, ${formatPhone(salon.phone)}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;

  return { subject: words.subject, html, text };
}

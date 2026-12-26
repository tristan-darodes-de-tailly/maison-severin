import { randomInt } from "node:crypto";
import { expect, test as base, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import { testDatabaseUrl } from "../support/test-database";

/**
 * Chaque test vient d'une adresse différente : la limitation de débit compte par
 * visiteur, et un test ne doit pas consommer les essais d'un autre.
 */
export const test = base.extend<{ sql: postgres.Sql }>({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ "x-real-ip": `198.51.100.${randomInt(256)}-${randomInt(1e9)}` });
  },
  sql: async ({}, provide) => {
    const sql = postgres(testDatabaseUrl(), { max: 1 });
    await provide(sql);
    await sql.end();
  },
});
export { expect };

export const JEANNE = {
  "Prénom": "Jeanne",
  Nom: "Fabre",
  Courriel: "jeanne.fabre@courriel.example",
  "Téléphone": "06 39 98 12 34",
};

/** Les heures proposées, « 14:30 ». */
export const times = (page: Page): Locator => page.getByRole("radio", { name: /^\d\d:\d\d$/ });

/** Choisit le cinquième jour ouvert, loin de la limite d'annulation. */
export async function pickLaterDay(page: Page): Promise<void> {
  const days = page.getByRole("group", { name: /Quel jour/ }).getByRole("radio", { disabled: false });
  await days.nth(4).check();
}

/** Coche la première heure libre et la renvoie. */
export async function pickFirstTime(page: Page): Promise<string> {
  const first = times(page).first();
  await first.check();
  return (await first.getAttribute("aria-label")) ?? (await first.locator("..").innerText()).trim();
}

export async function fillDetails(page: Page, details = JEANNE): Promise<void> {
  for (const [label, value] of Object.entries(details)) {
    await page.getByRole("textbox", { name: label, exact: true }).fill(value);
  }
}

/**
 * Réserve sans compte à partir d'un lien direct vers le choix de l'horaire.
 */
export async function bookAsGuest(
  page: Page,
  query: string,
  { laterDay = false } = {},
): Promise<{ token: string; time: string }> {
  await page.goto(`/reserver?${query}&etape=horaire`);
  if (laterDay) await pickLaterDay(page);
  const time = await pickFirstTime(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: "Confirmer" }).click();
  await page.waitForURL(/\/confirmation$/);
  return { token: new URL(page.url()).pathname.split("/")[2], time };
}

export async function enterAs(page: Page, profile: "gérant" | "coiffeur" | "client"): Promise<void> {
  await page.goto("/connexion");
  await page.getByRole("button", { name: `Entrer comme ${profile}` }).click();
  await page.waitForURL(profile === "client" ? /\/compte$/ : /\/salon/);
}

/**
 * Captures d'écran de contrôle, dans `.screens/`. L'application doit tourner :
 *   npm run screens                 toutes les scènes
 *   npm run screens -- accueil      les scènes dont le nom contient « accueil »
 */
import { mkdir, rm } from "node:fs/promises";
import { and, asc, desc, eq, gt, lt, sql, type SQL } from "drizzle-orm";
import { chromium, type Browser, type Page } from "playwright";
import { db } from "@/db";
import { appointments } from "@/db/schema";

const BASE_URL = process.env.SCREENS_URL ?? "http://localhost:3200";
const OUTPUT = ".screens";
const SLICE_HEIGHT = 1600;
const VIEWPORTS = {
  bureau: { width: 1440, height: 900 },
  telephone: { width: 390, height: 844 },
};

/** Largeur des plus petits téléphones : seul le débordement est contrôlé. */
const NARROW = { width: 360, height: 740 };

type Profile = "gerant" | "coiffeur" | "client";
interface Scene {
  name: string;
  path: string;
  as?: Profile;
  /** Prépare la page juste avant la capture. */
  prepare?: (page: Page) => Promise<void>;
  /** Limite la capture à la partie visible, pour les éléments fixes. */
  viewportOnly?: boolean;
}

/** Lien personnel d'un rendez-vous de démonstration qui répond au critère. */
async function personalLink(where: SQL | undefined, order: SQL): Promise<string> {
  const [found] = await db()
    .select({ token: appointments.manageToken })
    .from(appointments)
    .where(where)
    .orderBy(order)
    .limit(1);
  if (!found) throw new Error("Aucun rendez-vous de ce type. Lancez `npm run db:seed`.");
  return `/rendez-vous/${found.token}`;
}
const isConfirmed = eq(appointments.status, "confirmed");
const inHours = (hours: number) => sql`now() + make_interval(hours => ${hours})`;
const upcoming = await personalLink(
  and(isConfirmed, gt(appointments.startsAt, inHours(96))),
  asc(appointments.startsAt),
);
const cancelled = await personalLink(eq(appointments.status, "cancelled"), desc(appointments.startsAt));
const past = await personalLink(lt(appointments.startsAt, inHours(-24)), desc(appointments.startsAt));

const BOOKING = "/reserver?prestation=coupe-homme,barbe";
const settle = (page: Page) => page.waitForTimeout(600);

async function openDetails(page: Page) {
  await page.getByRole("radio", { name: /^\d\d:\d\d$/ }).first().check();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Confirmer" }).waitFor();
  await settle(page);
}

const SCENES: Scene[] = [
  { name: "accueil", path: "/" },
  { name: "connexion", path: "/connexion" },
  { name: "inscription", path: "/inscription" },
  {
    name: "connexion-erreur",
    path: "/connexion",
    prepare: async (page) => {
      await page.getByLabel("Courriel").fill("personne@courriel.example");
      await page.getByLabel("Mot de passe").fill("mauvais mot de passe");
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.getByRole("alert").filter({ hasText: /\S/ }).first().waitFor();
    },
  },
  { name: "reserver-0-vide", path: "/reserver" },
  { name: "reserver-1-prestations", path: BOOKING },
  { name: "reserver-2-coiffeur", path: `${BOOKING}&etape=coiffeur` },
  { name: "reserver-3-horaire", path: `${BOOKING}&coiffeur=malo&etape=horaire`, prepare: settle },
  {
    name: "reserver-4-coordonnees",
    path: `${BOOKING}&coiffeur=malo&etape=horaire`,
    prepare: openDetails,
  },
  {
    name: "reserver-5-erreurs",
    path: `${BOOKING}&coiffeur=malo&etape=horaire`,
    prepare: async (page) => {
      await openDetails(page);
      await page.getByRole("button", { name: "Confirmer" }).click();
      await page.locator("[aria-invalid=true]").first().waitFor();
    },
  },
  {
    name: "reserver-6-connecte",
    path: `${BOOKING}&coiffeur=malo&etape=horaire`,
    as: "client",
    prepare: openDetails,
  },
  { name: "rendez-vous-confirmation", path: `${upcoming}/confirmation` },
  { name: "rendez-vous-courriel", path: `${upcoming}/courriel`, prepare: settle },
  { name: "rendez-vous-gestion", path: upcoming },
  { name: "rendez-vous-deplacer", path: `${upcoming}/deplacer`, prepare: settle },
  {
    name: "rendez-vous-annuler",
    path: upcoming,
    prepare: async (page) => {
      await page.getByRole("button", { name: "Annuler" }).click();
      await page.getByRole("dialog").waitFor();
    },
    viewportOnly: true,
  },
  { name: "rendez-vous-annule", path: cancelled },
  { name: "rendez-vous-passe", path: past },
  { name: "rendez-vous-introuvable", path: "/rendez-vous/inconnu" },
  { name: "compte", path: "/compte", as: "client" },
  { name: "compte-coordonnees", path: "/compte/coordonnees", as: "client" },
  { name: "hors-ligne", path: "/hors-ligne.html" },
  { name: "composants", path: "/composants" },
  {
    name: "dialogue",
    path: "/composants",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Notifier une réussite" }).click();
      await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
      await page.getByRole("dialog").waitFor();
    },
    viewportOnly: true,
  },
  { name: "salon-tableau-de-bord", path: "/salon", as: "gerant" },
  { name: "salon-agenda", path: "/salon/agenda", as: "gerant" },
  { name: "salon-reglages", path: "/salon/reglages", as: "gerant" },
  {
    name: "salon-menu-plus",
    path: "/salon/agenda",
    as: "gerant",
    prepare: async (page) => {
      const more = page.getByRole("button", { name: "Plus" });
      if (await more.isVisible()) await more.click();
    },
    viewportOnly: true,
  },
  { name: "salon-agenda-coiffeur", path: "/salon/agenda", as: "coiffeur" },
];

async function signIn(page: Page, profile: Profile): Promise<void> {
  await page.goto(`${BASE_URL}/connexion`);
  await page.getByRole("button", { name: `Entrer comme ${profile === "gerant" ? "gérant" : profile}` }).click();
  await page.waitForURL(/\/(salon|compte)/);
}

async function capture(browser: Browser, scene: Scene, device: keyof typeof VIEWPORTS) {
  const viewport = VIEWPORTS[device];
  const context = await browser.newContext({
    viewport,
    locale: "fr-FR",
    reducedMotion: "reduce",
    isMobile: device === "telephone",
    hasTouch: device === "telephone",
  });
  const page = await context.newPage();
  if (scene.as) await signIn(page, scene.as);
  await page.goto(BASE_URL + scene.path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Pastille du serveur de développement.
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  await scene.prepare?.(page);

  const { height, overflow } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  if (overflow > 0) console.warn(`  débordement horizontal de ${overflow} px : ${scene.name}`);

  if (device === "telephone") {
    await page.setViewportSize(NARROW);
    const excess = await page.evaluate(() => document.documentElement.scrollWidth - 360);
    if (excess > 0) console.warn(`  débordement de ${excess} px en 360 px : ${scene.name}`);
    await page.setViewportSize(viewport);
  }

  // Sans quoi l'en-tête collant apparaît au milieu d'une capture pleine page.
  if (!scene.viewportOnly) await page.evaluate(() => window.scrollTo(0, 0));

  if (scene.viewportOnly) {
    await page.screenshot({ path: `${OUTPUT}/${scene.name}-${device}.png` });
    console.log(`${scene.name} (${device}) : partie visible`);
    await context.close();
    return;
  }

  const slices = Math.ceil(height / SLICE_HEIGHT);
  for (let index = 0; index < slices; index++) {
    const y = index * SLICE_HEIGHT;
    const suffix = slices > 1 ? `-${index + 1}` : "";
    await page.screenshot({
      path: `${OUTPUT}/${scene.name}-${device}${suffix}.png`,
      fullPage: true,
      clip: { x: 0, y, width: viewport.width, height: Math.min(SLICE_HEIGHT, height - y) },
    });
  }
  console.log(`${scene.name} (${device}) : ${slices} image${slices > 1 ? "s" : ""}`);
  await context.close();
}

const filter = process.argv[2] ?? "";
const scenes = SCENES.filter((scene) => scene.name.includes(filter));
if (!filter) await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const scene of scenes) {
    for (const device of Object.keys(VIEWPORTS) as (keyof typeof VIEWPORTS)[]) {
      await capture(browser, scene, device);
    }
  }
} finally {
  await browser.close();
  await db().close();
}

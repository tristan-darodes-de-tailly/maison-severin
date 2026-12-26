/**
 * Captures d'écran de contrôle, dans `.screens/`. L'application doit tourner :
 *   npm run screens                 toutes les scènes
 *   npm run screens -- accueil      les scènes dont le nom contient « accueil »
 */
import { mkdir, rm } from "node:fs/promises";
import { chromium, type Browser, type Page } from "playwright";

const BASE_URL = process.env.SCREENS_URL ?? "http://localhost:3200";
const OUTPUT = ".screens";
const SLICE_HEIGHT = 1600;
const VIEWPORTS = {
  bureau: { width: 1440, height: 900 },
  telephone: { width: 390, height: 844 },
};

type Profile = "gerant" | "coiffeur";
interface Scene {
  name: string;
  path: string;
  as?: Profile;
  /** Prépare la page juste avant la capture. */
  prepare?: (page: Page) => Promise<void>;
  /** Limite la capture à la partie visible, pour les éléments fixes. */
  viewportOnly?: boolean;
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
  { name: "reserver", path: "/reserver" },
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
  await page.getByRole("button", { name: `Entrer comme ${profile === "gerant" ? "gérant" : "coiffeur"}` }).click();
  await page.waitForURL(/\/salon/);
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
}

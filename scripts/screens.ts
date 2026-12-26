/**
 * Captures d'écran de contrôle, dans `.screens/`. L'application doit tourner :
 *   npm run screens                 toutes les scènes
 *   npm run screens -- accueil      les scènes dont le nom contient « accueil »
 */
import { mkdir, rm } from "node:fs/promises";
import { and, asc, desc, eq, gt, lt, sql, type SQL } from "drizzle-orm";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { db } from "@/db";
import { appointments, customers } from "@/db/schema";
import { getLandingDay } from "@/server/salon/agenda";
import { addDays, localDateOf, weekdayOf } from "@/lib/time";

const BASE_URL = process.env.SCREENS_URL ?? "http://localhost:3200";
const OUTPUT = ".screens";
const SLICE_HEIGHT = 1600;
const VIEWPORTS = {
  bureau: { width: 1440, height: 900 },
  tablette: { width: 1024, height: 768 },
  telephone: { width: 390, height: 844 },
};

type Device = keyof typeof VIEWPORTS;

/** Largeur des plus petits téléphones : seul le débordement est contrôlé. */
const NARROW = { width: 360, height: 740 };

type Profile = "gerant" | "coiffeur" | "client";
interface Scene {
  name: string;
  path: string;
  as?: Profile;
  /** Prépare la page juste avant la capture. */
  prepare?: (page: Page) => Promise<void>;
  /** Appareils concernés. Par défaut : bureau et téléphone, plus la tablette au salon. */
  on?: Device[];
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

/* ---------------------------------------------------------------- Espace salon */

const today = localDateOf(new Date());
const landing = await getLandingDay(db(), new Date());
/** Un samedi à venir, la journée la plus chargée ; un mercredi, où Malo travaille. */
const nextDay = (weekday: number) => {
  let date = addDays(today, 1);
  while (weekdayOf(date) !== weekday) date = addDays(date, 1);
  return date;
};
const saturday = nextDay(6);
const agendaOf = (date: string, rest = "") => `/salon/agenda?jour=${date}${rest}`;
const [regular] = await db()
  .select({ id: appointments.customerId })
  .from(appointments)
  .innerJoin(customers, eq(customers.id, appointments.customerId))
  .where(sql`${customers.notes} <> ''`)
  .groupBy(appointments.customerId)
  .orderBy(desc(sql`count(*)`))
  .limit(1);

/** Bloc de l'agenda, ou ligne de la liste au téléphone. */
const firstAppointment = (page: Page) =>
  page.locator("[data-appointment]:visible, main ol button:visible").nth(1);

async function openDialog(page: Page, button: string | RegExp, exact = true) {
  await page.getByRole("button", { name: button, exact }).filter({ visible: true }).first().click();
  await page.getByRole("dialog").waitFor();
  await settle(page);
}

/** Glisse un rendez-vous de Séverin vers une colonne et garde la souris enfoncée. */
async function dragOver(page: Page, column: number, shift = 48) {
  const block = page.locator("[data-column]").first().locator("[data-appointment].cursor-grab");
  const source = (await block.filter({ hasText: "Coupe homme" }).first().boundingBox())!;
  const lane = (await page.locator("[data-column]").nth(column).boundingBox())!;
  await page.mouse.move(source.x + 40, source.y + 10);
  await page.mouse.down();
  await page.mouse.move(source.x + 60, source.y + 30, { steps: 4 });
  await page.mouse.move(lane.x + 60, source.y + 10 + shift, { steps: 8 });
  await settle(page);
}

async function selectMalo(page: Page) {
  await page.getByRole("button", { name: /^Malo/ }).click();
  await settle(page);
}

/** Colonne de Malo, qui coupe les hommes et commence à 10 h le mercredi. */
const MALO = 2;

const SALON_SCENES: Scene[] = [
  { name: "salon-tableau-de-bord", path: "/salon", as: "gerant", prepare: settle },
  {
    name: "salon-tableau-de-bord-mois-dernier",
    path: "/salon?periode=mois-dernier",
    as: "gerant",
    prepare: settle,
    on: ["bureau"],
  },
  { name: "salon-journee-coiffeur", path: "/salon", as: "coiffeur", prepare: settle },
  { name: "salon-agenda-aujourdhui", path: agendaOf(landing), as: "gerant", viewportOnly: true },
  { name: "salon-agenda-samedi", path: agendaOf(saturday), as: "gerant" },
  { name: "salon-agenda-coiffeur", path: agendaOf(saturday), as: "coiffeur", viewportOnly: true },
  { name: "salon-semaine-equipe", path: agendaOf(saturday, "&vue=semaine"), as: "gerant" },
  {
    name: "salon-semaine-coiffeur",
    path: agendaOf(saturday, "&vue=semaine&coiffeur=malo"),
    as: "gerant",
  },
  {
    name: "salon-rendez-vous-detail",
    path: agendaOf(saturday),
    as: "gerant",
    prepare: async (page) => {
      await firstAppointment(page).click();
      await page.getByRole("dialog").waitFor();
      await settle(page);
    },
    viewportOnly: true,
  },
  {
    name: "salon-deplacer",
    path: agendaOf(saturday),
    as: "gerant",
    prepare: async (page) => {
      await firstAppointment(page).click();
      await openDialog(page, "Déplacer…");
      await page.getByRole("combobox", { name: "Heure" }).selectOption({ index: 12 });
      await settle(page);
    },
    viewportOnly: true,
  },
  {
    name: "salon-creation",
    path: agendaOf(saturday),
    as: "gerant",
    prepare: async (page) => {
      await openDialog(page, "Rendez-vous");
      await page.getByRole("combobox", { name: "Chercher un client" }).fill("mar");
      await page.getByRole("option").nth(1).waitFor();
    },
    viewportOnly: true,
  },
  {
    name: "salon-creation-conflit",
    path: agendaOf(saturday),
    as: "gerant",
    prepare: async (page) => {
      await openDialog(page, "Rendez-vous");
      await page.getByRole("combobox", { name: "Coiffeur" }).selectOption({ label: "Séverin" });
      await page.getByRole("checkbox", { name: /^Coupe homme/ }).check();
      const taken = page.getByRole("combobox", { name: "Heure" }).locator("option", { hasText: "pris" });
      await page
        .getByRole("combobox", { name: "Heure" })
        .selectOption(await taken.nth(2).getAttribute("value"));
      await page.getByRole("region", { name: "Horaire" }).scrollIntoViewIfNeeded();
      await settle(page);
    },
    viewportOnly: true,
  },
  {
    name: "salon-glisser",
    path: agendaOf(nextDay(3)),
    as: "gerant",
    prepare: (page) => dragOver(page, MALO, 72),
    viewportOnly: true,
    on: ["bureau", "tablette"],
  },
  {
    name: "salon-glisser-refus",
    path: agendaOf(nextDay(3)),
    as: "gerant",
    prepare: (page) => dragOver(page, 1),
    viewportOnly: true,
    on: ["bureau", "tablette"],
  },
  {
    name: "salon-conflit-refuse",
    path: agendaOf(nextDay(3)),
    as: "gerant",
    prepare: async (page) => {
      await dragOver(page, 1);
      await page.mouse.up();
      await settle(page);
    },
    viewportOnly: true,
    on: ["bureau"],
  },
  {
    name: "salon-bloquer",
    path: agendaOf(saturday),
    as: "gerant",
    prepare: (page) => openDialog(page, /^Bloquer/, false),
    viewportOnly: true,
  },
  { name: "salon-clients", path: "/salon/clients", as: "gerant", prepare: settle },
  { name: "salon-clients-recherche", path: "/salon/clients?q=fab&tri=depense", as: "gerant", prepare: settle },
  { name: "salon-clients-vide", path: "/salon/clients?q=zzzz", as: "gerant", prepare: settle, on: ["telephone"] },
  { name: "salon-fiche-client", path: `/salon/clients/${regular.id}`, as: "gerant", prepare: settle },
  { name: "salon-prestations", path: "/salon/prestations", as: "gerant", prepare: settle },
  {
    name: "salon-prestation-edition",
    path: "/salon/prestations",
    as: "gerant",
    prepare: (page) => openDialog(page, "Modifier Coupe homme"),
    viewportOnly: true,
  },
  { name: "salon-equipe", path: "/salon/equipe", as: "gerant", prepare: selectMalo },
  {
    name: "salon-equipe-impact",
    path: "/salon/equipe",
    as: "gerant",
    prepare: async (page) => {
      await selectMalo(page);
      await page.getByRole("checkbox", { name: /^Coupe homme/ }).uncheck();
      await page.getByRole("button", { name: /Enregistrer les prestations/ }).click();
      await page.getByRole("dialog").waitFor();
      await settle(page);
    },
    viewportOnly: true,
  },
  { name: "salon-reglages", path: "/salon/reglages", as: "gerant", prepare: settle },
  { name: "salon-courriels", path: "/salon/courriels", as: "gerant", prepare: settle },
  {
    name: "salon-menu-plus",
    path: "/salon/agenda",
    as: "gerant",
    prepare: (page) => page.getByRole("button", { name: "Plus" }).click(),
    viewportOnly: true,
    on: ["telephone"],
  },
];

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
  ...SALON_SCENES,
];

async function signIn(page: Page, profile: Profile): Promise<void> {
  await page.goto(`${BASE_URL}/connexion`);
  await page.getByRole("button", { name: `Entrer comme ${profile === "gerant" ? "gérant" : profile}` }).click();
  await page.waitForURL(/\/(salon|compte)/);
}

/** Une session par profil : la connexion est limitée en nombre d'essais. */
const sessions = new Map<Profile, Awaited<ReturnType<BrowserContext["storageState"]>>>();
async function sessionOf(browser: Browser, profile: Profile) {
  const known = sessions.get(profile);
  if (known) return known;
  const context = await browser.newContext({ locale: "fr-FR" });
  await signIn(await context.newPage(), profile);
  const state = await context.storageState();
  await context.close();
  sessions.set(profile, state);
  return state;
}

async function capture(browser: Browser, scene: Scene, device: Device) {
  const viewport = VIEWPORTS[device];
  const context = await browser.newContext({
    viewport,
    locale: "fr-FR",
    reducedMotion: "reduce",
    isMobile: device === "telephone",
    hasTouch: device === "telephone",
    storageState: scene.as && (await sessionOf(browser, scene.as)),
  });
  const page = await context.newPage();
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

const ALL = Object.keys(VIEWPORTS) as Device[];
const filter = process.argv[2] ?? "";
const scenes = SCENES.filter((scene) => scene.name.includes(filter));
if (!filter) await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  // Champs de date et d'heure du système en français.
  args: ["--lang=fr-FR"],
  env: { ...process.env, LANGUAGE: "fr_FR" } as Record<string, string>,
});
try {
  for (const scene of scenes) {
    const isSalon = scene.name.startsWith("salon-");
    const devices = scene.on ?? (isSalon ? ALL : ALL.filter((device) => device !== "tablette"));
    for (const device of devices) {
      await capture(browser, scene, device);
    }
  }
} finally {
  await browser.close();
  await db().close();
}

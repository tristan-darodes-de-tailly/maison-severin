/**
 * Vidéos de démonstration, dans `../videos` (ou `VIDEOS_DIR`). L'application doit
 * tourner en production sur une base fraîchement peuplée, et `ffmpeg` être installé :
 *   npm run video                  les deux vidéos
 *   npm run video -- telephone     celles dont le nom contient « telephone »
 * Les gestes sont réels : relancer `npm run db:seed` ensuite.
 */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { chromium, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { hoursOf, refusalOf, SNAP, topOf } from "@/components/salon/agenda/geometry";
import { db } from "@/db";
import { appointments, customers, services } from "@/db/schema";
import { findRefusal } from "@/domain/booking";
import { addDays, fromLocal, HOUR, MINUTE } from "@/lib/time";
import { getAgenda, getLandingDay } from "@/server/salon/agenda";
import { loadPlanning, loadSettings } from "@/server/booking/planning";

const BASE_URL = process.env.SCREENS_URL ?? "http://localhost:3200";
const OUTPUT = process.env.VIDEOS_DIR ?? "../videos";
/** Enregistrements bruts, effacés après le montage. */
const DRAFTS = ".playwright";

/* -------------------------------------------------------------------- Pointeur */

/** Faux pointeur : une flèche qui suit la souris, ou un rond sous le doigt. */
function installPointer(isTouch: boolean) {
  const attach = () => {
    const pointer = document.createElement("div");
    pointer.setAttribute("aria-hidden", "true");
    Object.assign(pointer.style, {
      position: "fixed",
      zIndex: "2147483647",
      left: "0",
      top: "0",
      pointerEvents: "none",
      transition: isTouch ? "opacity 180ms, scale 180ms" : "scale 120ms",
      ...(isTouch
        ? {
            width: "44px",
            height: "44px",
            margin: "-22px 0 0 -22px",
            borderRadius: "50%",
            background: "rgb(12 14 18 / 0.28)",
            border: "2px solid rgb(255 255 255 / 0.85)",
            boxShadow: "0 1px 6px rgb(12 14 18 / 0.35)",
            boxSizing: "border-box",
            opacity: "0",
            scale: "1.35",
          }
        : { transformOrigin: "0 0" }),
    });
    if (!isTouch) {
      pointer.innerHTML =
        '<svg width="24" height="28" viewBox="0 0 24 28" style="display:block;filter:drop-shadow(0 1px 2px rgb(0 0 0 / .35))">' +
        '<path d="M2 1.5v21l5.6-5 3.6 8.3 4-1.7-3.6-8.2h7.6z" fill="#0c0e12" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    }
    document.documentElement.append(pointer);
    // Pas de soulignement rouge sous les noms saisis.
    document.documentElement.spellcheck = false;

    const place = (x: number, y: number) => {
      // Pas de translation : `scale` la multiplierait pendant un appui.
      pointer.style.left = `${x}px`;
      pointer.style.top = `${y}px`;
      sessionStorage.setItem("pointeur", `${x} ${y}`);
    };
    const known = sessionStorage.getItem("pointeur")?.split(" ").map(Number);
    if (known) place(known[0], known[1]);
    if (isTouch) {
      window.addEventListener("doigt", (event) => {
        const { x, y, isDown } = (event as CustomEvent<{ x: number; y: number; isDown: boolean }>).detail;
        place(x, y);
        pointer.style.opacity = isDown ? "1" : "0";
        pointer.style.scale = isDown ? "1" : "1.35";
      });
    } else {
      window.addEventListener("pointermove", (event) => place(event.clientX, event.clientY), true);
      window.addEventListener("pointerdown", () => (pointer.style.scale = "0.86"), true);
      window.addEventListener("pointerup", () => (pointer.style.scale = "1"), true);
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach);
  else attach();
}

/* ---------------------------------------------------------------------- Gestes */

const centerOf = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Doigt : le rond apparaît, appuie, puis s'efface. */
class Finger {
  constructor(private readonly page: Page) {}
  readonly pause = (milliseconds = 1000) => this.page.waitForTimeout(milliseconds);

  private show(x: number, y: number, isDown: boolean) {
    return this.page.evaluate(
      (detail) => window.dispatchEvent(new CustomEvent("doigt", { detail })),
      { x, y, isDown },
    );
  }
  async tap(target: Locator, after = 700) {
    const { x, y } = await centerOf(target);
    await this.show(x, y, true);
    await this.pause(280);
    await this.page.touchscreen.tap(x, y);
    await this.pause(120);
    await this.show(x, y, false);
    await this.pause(after);
  }
  async type(target: Locator, text: string) {
    await this.scrollTo(target);
    await this.tap(target, 150);
    await this.page.keyboard.type(text, { delay: 45 });
    await this.pause(200);
  }
  /** Amène l'élément au tiers de l'écran, comme on fait défiler du pouce. */
  async scrollTo(target: Locator) {
    const moved = await target.evaluate((element) => {
      const before = window.scrollY;
      const wanted = before + element.getBoundingClientRect().top - window.innerHeight * 0.35;
      const top = Math.max(0, Math.min(wanted, document.documentElement.scrollHeight - window.innerHeight));
      window.scrollTo({ top, behavior: "smooth" });
      return Math.abs(top - before) > 4;
    });
    if (moved) await this.pause(750);
  }
}

class Mouse {
  private at = { x: 720, y: 520 };
  constructor(private readonly page: Page) {}
  readonly pause = (milliseconds = 1000) => this.page.waitForTimeout(milliseconds);

  /** Trajet progressif, ralenti à l'arrivée. */
  async glide(x: number, y: number, duration = 650) {
    const from = this.at;
    const steps = Math.max(8, Math.round(duration / 20));
    for (let step = 1; step <= steps; step++) {
      const progress = 1 - (1 - step / steps) ** 3;
      await this.page.mouse.move(from.x + (x - from.x) * progress, from.y + (y - from.y) * progress);
      await this.pause(12);
    }
    this.at = { x, y };
  }
  async press(x: number, y: number, after: number) {
    await this.glide(x, y);
    await this.pause(180);
    await this.page.mouse.down();
    await this.pause(90);
    await this.page.mouse.up();
    await this.pause(after);
  }
  async click(target: Locator, after = 800) {
    const { x, y } = await centerOf(target);
    await this.press(x, y, after);
  }
  async type(target: Locator, text: string) {
    await this.click(target, 200);
    await this.page.keyboard.type(text, { delay: 80 });
  }
  async scroll(distance: number) {
    for (let step = 0; step < 30; step++) {
      await this.page.mouse.wheel(0, distance / 30);
      await this.pause(22);
    }
  }
}

/* ------------------------------------------------------------------- Téléphone */

async function bookOnPhone(page: Page) {
  const finger = new Finger(page);
  const button = (name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true }).first();

  await finger.pause(2000);
  await finger.scrollTo(page.getByRole("heading", { name: /^Aujourd’hui|^Demain|créneau/ }).first());
  await finger.pause(1500);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await finger.pause(800);
  await finger.tap(page.getByRole("main").getByRole("link", { name: "Prendre rendez-vous" }).first());
  await page.waitForURL(/\/reserver/);
  await finger.pause(900);

  await finger.tap(page.getByRole("checkbox", { name: /Coupe homme/ }));
  const beard = page.getByRole("checkbox", { name: /Taille de barbe/ });
  await finger.scrollTo(beard);
  await finger.tap(beard, 1500);
  await finger.tap(button(/^Continuer/), 1300);

  await finger.tap(page.getByRole("radio", { name: /Malo/ }), 900);
  await finger.tap(button(/^Continuer/), 1500);

  const days = page.getByRole("group", { name: /Quel jour/ }).getByRole("radio", { disabled: false });
  await finger.tap(days.nth(1), 1500);
  await finger.tap(page.getByRole("radio", { name: /^\d\d:\d\d$/ }).nth(1), 1000);
  await finger.tap(button(/^Continuer/), 1200);

  const field = (name: string) => page.getByRole("textbox", { name, exact: true });
  await finger.type(field("Prénom"), "Jeanne");
  await finger.type(field("Nom"), "Fabre");
  await finger.type(field("Courriel"), "jeanne.fabre@courriel.example");
  await finger.type(field("Téléphone"), "06 39 98 12 34");
  await finger.pause(500);
  await finger.tap(button("Confirmer"), 0);
  await page.waitForURL(/\/confirmation$/);
  await finger.pause(2800);
  await page.evaluate(() => window.scrollTo({ top: 420, behavior: "smooth" }));
  await finger.pause(3000);
}

/* ---------------------------------------------------------------- Espace salon */

/**
 * Le premier jour où un rendez-vous peut changer de coiffeur et où une coupe homme
 * tient encore. Le moteur de créneaux choisit : la vidéo se rejoue n'importe quand.
 */
async function findStage() {
  const now = new Date();
  const [cut] = await db().select().from(services).where(eq(services.name, "Coupe homme")).limit(1);
  const landing = await getLandingDay(db(), now);
  const settings = await loadSettings(db());

  for (let step = 0; step < 10; step++) {
    const date = addDays(landing, step);
    const data = await getAgenda(db(), { from: date, to: date }, now);
    const planning = await loadPlanning(db(), settings, { from: date, to: date });
    const hours = hoursOf(data, [date]);
    // Le haut de la grille : ce qui se voit sans défiler.
    const quarters: number[] = [];
    for (let minutes = hours.startMinute + 30; minutes < hours.startMinute + 6 * 60; minutes += SNAP) {
      quarters.push(fromLocal(date, minutes).getTime());
    }
    const blockedMinutes = cut.durationMinutes + cut.bufferMinutes;
    const openings = data.stylists.flatMap(({ id }) =>
      quarters
        .filter((start) => {
          const request = { serviceIds: [cut.id], blockedMinutes, stylistId: id };
          return !findRefusal(planning, request, new Date(start), now, "salon");
        })
        .map((start) => ({ stylistId: id, start })),
    );
    for (const moved of data.appointments) {
      if (moved.status !== "confirmed" || !quarters.includes(moved.start) || moved.start < now.getTime()) continue;
      for (const { id } of data.stylists) {
        if (id === moved.stylistId) continue;
        const start = quarters.find(
          (quarter) =>
            Math.abs(quarter - moved.start) <= 3 * HOUR &&
            !refusalOf(data.planning, data.appointments, moved, { stylistId: id, start: quarter }, now),
        );
        if (start === undefined) continue;
        const end = start + moved.blockedUntil - moved.start;
        const opening = openings.find(
          (slot) => slot.stylistId !== id || slot.start >= end || slot.start + blockedMinutes * MINUTE <= start,
        );
        if (!opening) continue;
        const place = (slot: { stylistId: string; start: number }) => ({
          column: data.stylists.findIndex((stylist) => stylist.id === slot.stylistId),
          top: topOf(slot.start, hours),
        });
        return { step, moved, target: place({ stylistId: id, start }), opening: place(opening) };
      }
    }
  }
  throw new Error("Aucun déplacement possible. Lancez `npm run db:seed`.");
}

async function tourSalon(page: Page) {
  const mouse = new Mouse(page);
  const stage = await findStage();
  const [regular] = await db()
    .select({ firstName: customers.firstName, lastName: customers.lastName })
    .from(customers)
    .innerJoin(appointments, eq(appointments.customerId, customers.id))
    .where(sql`${customers.notes} <> ''`)
    .groupBy(customers.id)
    .orderBy(desc(count()), asc(customers.lastName))
    .limit(1);
  const menu = (name: string) =>
    page.getByRole("navigation", { name: "Espace salon" }).getByRole("link", { name }).filter({ visible: true });
  const close = page.getByRole("dialog").getByRole("button", { name: "Fermer" });
  const lane = (index: number) => page.locator("[data-column]").nth(index);

  await mouse.glide(700, 480, 500);
  await mouse.pause(900);
  await mouse.click(page.getByRole("button", { name: "Entrer comme gérant" }), 0);
  await page.waitForURL(/\/salon$/);
  await mouse.pause(2200);
  await mouse.glide(840, 560);
  await mouse.scroll(620);
  await mouse.pause(2000);
  await mouse.scroll(700);
  await mouse.pause(700);
  // Survol d'une semaine du graphique.
  const week = (await page.getByRole("link", { name: /cette semaine/ }).last().boundingBox())!;
  await mouse.glide(week.x + week.width / 2, week.y + week.height - 60);
  await mouse.pause(1700);

  await mouse.click(menu("Agenda"), 0);
  await page.waitForURL(/\/agenda/);
  await lane(0).waitFor();
  await mouse.pause(1500);
  for (let step = 0; step < stage.step; step++) {
    await mouse.click(page.getByRole("button", { name: "Jour suivant" }), 900);
  }

  // Glisser vers un autre coiffeur.
  const block = page.locator(`[data-appointment="${stage.moved.id}"]`);
  const from = (await block.boundingBox())!;
  const to = (await lane(stage.target.column).boundingBox())!;
  await mouse.glide(from.x + 60, from.y + 12);
  await mouse.pause(350);
  await page.mouse.down();
  await mouse.glide(to.x + 60, to.y + stage.target.top + 12, 1800);
  await mouse.pause(900);
  await page.mouse.up();
  await page.getByText("Rendez-vous déplacé", { exact: true }).first().waitFor();
  await mouse.pause(1800);

  await mouse.click(block, 2400);
  await mouse.click(close, 700);

  // Appel d'un client : on touche une place libre.
  const free = (await lane(stage.opening.column).boundingBox())!;
  await mouse.press(free.x + free.width / 2, free.y + stage.opening.top + 12, 1000);
  const panel = page.getByRole("dialog", { name: "Nouveau rendez-vous" });
  await mouse.type(panel.getByRole("combobox", { name: "Chercher un client" }), "Marius");
  const found = panel.getByRole("option", { name: /^Marius/ }).first();
  await found.waitFor();
  await mouse.pause(700);
  await mouse.click(found, 600);
  await mouse.click(panel.getByRole("checkbox", { name: /^Coupe homme/ }), 900);
  await mouse.click(panel.getByRole("button", { name: "Enregistrer" }), 0);
  await page.getByText("Rendez-vous enregistré", { exact: true }).first().waitFor();
  await mouse.pause(2000);

  await mouse.click(menu("Clients"), 0);
  await page.waitForURL(/\/clients/);
  await mouse.pause(900);
  await mouse.type(page.getByPlaceholder("Nom, téléphone ou courriel"), regular.lastName);
  const row = page.getByRole("link", { name: `${regular.lastName} ${regular.firstName}`, exact: true });
  await row.waitFor();
  await mouse.pause(900);
  await mouse.click(row, 0);
  await page.waitForURL(/\/clients\/.+/);
  await mouse.pause(500);
  await mouse.glide(1330, 470);
  await mouse.pause(3400);
}

/* -------------------------------------------------------------- Enregistrement */

interface Film {
  name: string;
  path: string;
  /** Pixels de la vidéo par pixel de la page. */
  scale: number;
  context: BrowserContextOptions & { viewport: { width: number; height: number } };
  play: (page: Page) => Promise<void>;
}

const FILMS: Film[] = [
  {
    name: "reservation-telephone",
    path: "/",
    scale: 2,
    context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    play: bookOnPhone,
  },
  {
    name: "espace-salon",
    path: "/connexion",
    scale: 1,
    context: { viewport: { width: 1440, height: 900 } },
    play: tourSalon,
  },
];

const ffmpeg = (...parameters: string[]) =>
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...parameters], { stdio: "inherit" });
const hasX264 = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }).includes(" libx264 ");
const H264 = hasX264 ? ["-c:v", "libx264", "-crf", "18", "-preset", "slow"] : ["-c:v", "libopenh264", "-b:v", "5M"];

async function record({ name, path, scale, context: options, play }: Film) {
  const { viewport } = options;
  await mkdir(DRAFTS, { recursive: true });
  const folder = await mkdtemp(join(DRAFTS, "video-"));
  const browser = await chromium.launch({
    channel: "chrome",
    // L'enregistrement ignore `deviceScaleFactor` : la densité se règle au lancement.
    args: ["--lang=fr-FR", `--force-device-scale-factor=${scale}`],
    env: { ...process.env, LANGUAGE: "fr_FR" } as Record<string, string>,
  });
  try {
    const context = await browser.newContext({
      ...options,
      deviceScaleFactor: scale,
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
      recordVideo: {
        dir: folder,
        size: { width: viewport.width * scale, height: viewport.height * scale },
      },
    });
    // `tsx` entoure les fonctions d'un appel à `__name`, inconnu de la page.
    await context.addInitScript("globalThis.__name = (value) => value");
    await context.addInitScript(installPointer, Boolean(options.hasTouch));
    const page = await context.newPage();
    const opened = Date.now();
    await page.goto(BASE_URL + path, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    // Tout ce qui précède, page blanche comprise, est coupé.
    const lead = (Date.now() - opened) / 1000;
    await play(page);
    await context.close();

    const source = await page.video()!.path();
    const target = join(OUTPUT, name);
    const cut = ["-ss", lead.toFixed(2), "-i", source, "-an", "-pix_fmt", "yuv420p"];
    ffmpeg(...cut, "-c:v", "libvpx-vp9", "-crf", "24", "-b:v", "0", "-row-mt", "1", `${target}.webm`);
    ffmpeg(...cut, ...H264, "-movflags", "+faststart", `${target}.mp4`);
    console.log(`${name} : ${target}.webm et .mp4`);
  } finally {
    await browser.close();
    await rm(folder, { recursive: true, force: true });
  }
}

await mkdir(OUTPUT, { recursive: true });
try {
  for (const film of FILMS.filter(({ name }) => name.includes(process.argv[2] ?? ""))) await record(film);
} finally {
  await db().close();
}

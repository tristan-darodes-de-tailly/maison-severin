import type { Locator, Page } from "@playwright/test";
import type { Sql } from "postgres";
import { addDays, localDateOf, weekdayOf, type LocalDate } from "@/lib/time";
import { enterAs, expect, test } from "./support";

/** Tablette de caisse, et téléphone dans la poche. */
const TABLET = { viewport: { width: 1024, height: 768 }, isMobile: false, hasTouch: false };

/**
 * Un mercredi dans une quinzaine, vidé de ses rendez-vous. Ce jour-là, Séverin
 * travaille de 9 h à 13 h ; Malo de 10 h à 14 h puis de 15 h à 19 h.
 */
async function emptyWednesday(sql: Sql): Promise<LocalDate> {
  let date = addDays(localDateOf(new Date()), 14);
  while (weekdayOf(date) !== 3) date = addDays(date, 1);
  await sql`delete from appointments where (starts_at at time zone 'Europe/Paris')::date = ${date}`;
  await sql`delete from time_off where starts_at < ${date}::date + 2 and ends_at > ${date}::date - 1`;
  return date;
}

const toast = (page: Page, title: string) =>
  page.getByRole("region", { name: /Notification/ }).getByText(title, { exact: true });
const block = (page: Page, name: string) => page.locator("[data-appointment]", { hasText: name });
const lane = (page: Page, index: number) => page.locator("[data-column]").nth(index);
const MALO = 2;

async function takeCall(
  page: Page,
  { date, firstName, time, stylist = "Séverin" }: { date: string; firstName: string; time: string; stylist?: string },
): Promise<void> {
  await page.goto(`/salon/agenda?jour=${date}`);
  await page.getByRole("button", { name: "Rendez-vous", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Nouveau rendez-vous" });
  await panel.getByRole("combobox", { name: "Chercher un client" }).fill(`${firstName} Verdier`);
  await panel.getByRole("option", { name: /Créer une fiche/ }).click();
  await expect(panel.getByRole("textbox", { name: "Prénom" })).toHaveValue(firstName);
  await panel.getByRole("textbox", { name: "Téléphone" }).fill("06 39 98 55 11");
  await panel.getByRole("combobox", { name: "Coiffeur" }).selectOption({ label: stylist });
  await panel.getByRole("checkbox", { name: /^Coupe homme/ }).check();
  await panel.getByRole("combobox", { name: "Heure" }).selectOption({ label: time });
  await expect(panel.getByRole("status")).toContainText("Libre");
  await panel.getByRole("button", { name: "Enregistrer" }).click();
  await expect(toast(page, "Rendez-vous enregistré")).toBeVisible();
}

/** Glisse un bloc vers une colonne, `offset` pixels sous le haut de la grille. */
async function drag(page: Page, source: Locator, target: Locator, offset: number): Promise<void> {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x + 60, to.y + offset + 10, { steps: 10 });
}

/** Une heure de grille, en pixels. */
const HOUR = 96;

test.describe("agenda sur tablette", () => {
  test.use(TABLET);

  test("rendez-vous pris au téléphone, puis déplacé par le menu au clavier", async ({ page, sql }) => {
    const date = await emptyWednesday(sql);
    await enterAs(page, "gérant");
    await takeCall(page, { date, firstName: "Margaux", time: "10:00" });
    await expect(block(page, "Margaux Verdier")).toBeVisible();

    // La même place, demandée une seconde fois, est signalée avant d'enregistrer.
    await page.getByRole("button", { name: "Rendez-vous", exact: true }).click();
    const creation = page.getByRole("dialog", { name: "Nouveau rendez-vous" });
    await creation.getByRole("checkbox", { name: /^Coupe homme/ }).check();
    await creation.getByRole("combobox", { name: "Coiffeur" }).selectOption({ label: "Séverin" });
    await creation.getByRole("combobox", { name: "Heure" }).selectOption({ label: "10:00 · indisponible" });
    await expect(creation.getByRole("region", { name: "Horaire" })).toContainText("Un rendez-vous occupe déjà");
    await page.keyboard.press("Escape");
    await expect(creation).toBeHidden();

    await block(page, "Margaux Verdier").focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Déplacer…" }).press("Enter");
    const move = page.getByRole("dialog", { name: "Déplacer le rendez-vous" });
    await move.getByRole("combobox", { name: "Coiffeur" }).selectOption({ label: "Malo" });
    await move.getByRole("combobox", { name: "Heure" }).selectOption({ label: "16:15" });
    await expect(move.getByRole("status")).toContainText("Libre avec Malo");
    await move.getByRole("button", { name: "Déplacer", exact: true }).press("Enter");
    await expect(toast(page, "Rendez-vous déplacé")).toBeVisible();
    await expect(lane(page, MALO).locator("[data-appointment]")).toHaveAccessibleName(/^16:15.*Margaux Verdier/);
    await expect(block(page, "Margaux Verdier")).toBeFocused();

    await page.reload();
    await expect(lane(page, MALO).locator("[data-appointment]")).toHaveAccessibleName(/^16:15.*Margaux Verdier/);
  });

  test("glisser-déposer : accepté, impossible, puis refusé par le serveur", async ({ page, sql }) => {
    const date = await emptyWednesday(sql);
    await enterAs(page, "gérant");
    await takeCall(page, { date, firstName: "Solène", time: "09:00" });
    const solene = block(page, "Solène Verdier");

    await drag(page, solene, lane(page, MALO), 2 * HOUR);
    await page.mouse.up();
    await expect(toast(page, "Rendez-vous déplacé")).toBeVisible();
    await expect(solene).toHaveAccessibleName(/^11:00/);

    // Nina ne coupe pas les hommes : rien ne part.
    await drag(page, solene, lane(page, 1), 2 * HOUR);
    await page.mouse.up();
    await expect(toast(page, "Déplacement impossible")).toBeVisible();
    await expect(solene).toHaveAccessibleName(/^11:00/);

    // Pendant le geste, un autre poste prend la place : l'écran ne le sait pas encore.
    await drag(page, solene, lane(page, MALO), 3 * HOUR);
    await sql`
      insert into time_off (stylist_id, kind, starts_at, ends_at)
      select id, 'break', (${date} || ' 12:00')::timestamp at time zone 'Europe/Paris',
        (${date} || ' 13:00')::timestamp at time zone 'Europe/Paris'
      from stylists where slug = 'malo'`;
    await page.mouse.up();
    await expect(toast(page, "Déplacement refusé, le rendez-vous est revenu à sa place")).toBeVisible();
    await expect(solene).toHaveAccessibleName(/^11:00/);
  });
});

/**
 * Glisse au doigt : appui long, déplacement, relâchement. Les événements sont
 * fabriqués, WebKit n'offrant pas de geste tactile continu à Playwright. Renvoie
 * `true` si la grille a bien retenu le défilement pendant le geste.
 */
async function dragByTouch(page: Page, source: Locator, target: Locator, offset: number): Promise<boolean> {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const send = (type: string, x: number, y: number) =>
    source.evaluate(
      (element, [type, x, y]) => {
        const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, isPrimary: true };
        element.dispatchEvent(new PointerEvent(`pointer${type}`, { ...init, pointerType: "touch", button: 0 }));
        return type === "move" && !element.dispatchEvent(new Event("touchmove", init));
      },
      [type, x, y] as const,
    );
  await send("down", from.x + 40, from.y + 10);
  await page.waitForTimeout(500);
  const isHeld = await send("move", to.x + 40, to.y + offset + 10);
  await send("up", to.x + 40, to.y + offset + 10);
  return isHeld;
}

test.describe("agenda au doigt", () => {
  test.use({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true });

  test("un appui long saisit le rendez-vous et le dépose ailleurs", async ({ page, sql }) => {
    const date = await emptyWednesday(sql);
    await enterAs(page, "gérant");
    await takeCall(page, { date, firstName: "Ondine", time: "09:00" });
    const ondine = block(page, "Ondine Verdier");
    expect(await dragByTouch(page, ondine, lane(page, MALO), 2 * HOUR)).toBe(true);
    await expect(toast(page, "Rendez-vous déplacé")).toBeVisible();
    await expect(lane(page, MALO).locator("[data-appointment]")).toHaveAccessibleName(/^Ondine Verdier 11:00/);
  });
});

test("pointage au téléphone, puis correction", async ({ page, sql }) => {
  const date = await emptyWednesday(sql);
  await enterAs(page, "coiffeur");
  await takeCall(page, { date, firstName: "Basile", time: "10:00", stylist: "Malo" });
  const [appointment] = await sql`
    select a.id from appointments a join customers c on c.id = a.customer_id
    where c.first_name = 'Basile' and c.last_name = 'Verdier'`;
  await sql`
    delete from appointments
    where stylist_id = (select stylist_id from appointments where id = ${appointment.id})
      and id <> ${appointment.id} and starts_at < now() + interval '2 hours'
      and blocked_until > now() - interval '2 hours'`;
  await sql`
    update appointments
    set starts_at = now() - interval '40 minutes', ends_at = now() - interval '10 minutes',
        blocked_until = now() - interval '5 minutes'
    where id = ${appointment.id}`;
  const status = async () =>
    (await sql`select status from appointments where id = ${appointment.id}`)[0].status;

  const [{ day }] = await sql`
    select to_char(now() - interval '40 minutes', 'YYYY-MM-DD') as day`;
  await page.goto(`/salon/agenda?jour=${day}`);
  await page.getByRole("button", { name: "Honoré : Basile Verdier", exact: true }).click();
  await expect(toast(page, "Honoré")).toBeVisible();
  await expect.poll(status).toBe("completed");
  await page.getByRole("button", { name: "Corriger" }).click();
  await expect(toast(page, "Pointage corrigé")).toBeVisible();
  await expect.poll(status).toBe("confirmed");
});

test("un prix modifié par le gérant se lit aussitôt sur l'accueil", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/34,50\s€/)).toHaveCount(0);
  await enterAs(page, "gérant");
  await page.goto("/salon/prestations");
  await page.getByRole("button", { name: /^Modifier Coupe homme/ }).first().click();
  await page.getByRole("textbox", { name: "Prix (€)" }).fill("34,50");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.goto("/");
  await expect(page.getByText(/34,50\s€/).first()).toBeVisible();
});

test("un coiffeur ajouté entre avec ses identifiants, puis perd l'accès", async ({ page, browser }) => {
  await enterAs(page, "gérant");
  await page.goto("/salon/equipe");
  await page.getByRole("button", { name: "Coiffeur", exact: true }).click();
  const email = "yanis@maison-severin.example";
  const details = { "Prénom": "Yanis", Nom: "Berthet", "Spécialité": "Barbier", Courriel: email };
  for (const [label, value] of Object.entries(details)) {
    await page.getByRole("textbox", { name: label, exact: true }).fill(value);
  }
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  const credentials = page.getByRole("dialog", { name: "Yanis rejoint l’équipe" });
  const password = await credentials.locator("dd").last().innerText();
  await page.getByRole("button", { name: "C’est noté" }).click();

  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": "203.0.113.21" } });
  const own = await context.newPage();
  const signIn = async () => {
    await own.goto("/connexion");
    await own.getByRole("textbox", { name: "Courriel" }).fill(email);
    await own.getByRole("textbox", { name: "Mot de passe" }).fill(password);
    await own.getByRole("button", { name: "Se connecter" }).click();
  };
  await signIn();
  await own.waitForURL(/\/salon/);

  // Sans horaires ni prestations, il n'est pas encore proposé aux clients.
  await own.goto("/");
  await expect(own.getByRole("link", { name: "Réserver avec Malo" })).toBeVisible();
  await expect(own.getByRole("link", { name: "Réserver avec Yanis" })).toHaveCount(0);

  await page.getByRole("switch", { name: "Yanis, actif" }).click();
  await expect(toast(page, "Yanis est inactif")).toBeVisible();
  await own.goto("/salon");
  await expect(own).toHaveURL(/\/connexion/);
  await signIn();
  await expect(own.getByText("Votre accès à l’espace salon a été coupé", { exact: false })).toBeVisible();
  await context.close();
});

test("un coiffeur n'atteint ni les chiffres ni la gestion", async ({ page }) => {
  await enterAs(page, "coiffeur");
  for (const path of ["prestations", "equipe", "reglages"]) {
    await page.goto(`/salon/${path}`);
    await expect(page).toHaveURL(/\/acces-reserve$/);
  }
  await page.goto("/salon");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/Chiffre d’affaires/)).toHaveCount(0);
  for (const name of ["Prestations", "Équipe", "Réglages"]) {
    await expect(page.getByRole("link", { name })).toHaveCount(0);
  }
  await page.goto("/salon/clients?tri=depense");
  await expect(page.getByRole("heading", { level: 1, name: "Clients" })).toBeVisible();
  await expect(page.getByText(/Dépensé/)).toHaveCount(0);
});

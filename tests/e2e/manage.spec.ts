import { bookAsGuest, enterAs, expect, pickFirstTime, pickLaterDay, test } from "./support";

test("déplacement puis annulation par le lien personnel", async ({ page }) => {
  const { token } = await bookAsGuest(page, "prestation=barbe&coiffeur=malo", { laterDay: true });
  await page.getByRole("link", { name: "Gérer mon rendez-vous" }).click();
  await page.getByRole("link", { name: "Déplacer" }).click();
  await pickLaterDay(page);
  const time = await pickFirstTime(page);
  await page.getByRole("button", { name: "Déplacer" }).click();
  await page.waitForURL(/fait=deplace/);
  await expect(page.getByRole("main").getByText(/C’est déplacé/)).toBeVisible();
  await expect(page.getByRole("main").getByText(time, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Annuler" }).click();
  const dialog = page.getByRole("dialog", { name: "Annuler ce rendez-vous ?" });
  await dialog.getByRole("button", { name: "Le garder" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Annuler" }).click();
  await dialog.getByRole("button", { name: "Annuler le rendez-vous" }).click();
  await page.waitForURL(/fait=annule/);
  await expect(page.getByRole("main").getByText("Rendez-vous annulé", { exact: true })).toBeVisible();

  // Plus rien à déplacer : la page renvoie au rendez-vous.
  await page.goto(`/rendez-vous/${token}/deplacer`);
  await expect(page).toHaveURL(new RegExp(`/rendez-vous/${token}$`));
  await page.goto(`/rendez-vous/${token}/courriel`);
  await expect(page.getByRole("link", { name: "Annulation" })).toHaveAttribute("aria-current", "page");
});

test("limite dépassée, puis rendez-vous passé", async ({ page, sql }) => {
  const { token } = await bookAsGuest(page, "prestation=frange&coiffeur=nina");
  await sql`
    delete from appointments
    where manage_token <> ${token} and status = 'confirmed'
      and stylist_id = (select stylist_id from appointments where manage_token = ${token})
      and starts_at < now() + interval '6 hours' and blocked_until > now()`;
  const move = (delay: string) => sql`
    update appointments
    set starts_at = now() + ${delay}::interval,
        ends_at = now() + ${delay}::interval + interval '15 minutes',
        blocked_until = now() + ${delay}::interval + interval '15 minutes'
    where manage_token = ${token}`;

  await move("2 hours");
  await page.goto(`/rendez-vous/${token}`);
  await expect(page.getByRole("main").getByText(/ne se modifie plus en ligne/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Déplacer" })).toHaveCount(0);

  await move("-400 days");
  await page.goto(`/rendez-vous/${token}`);
  await expect(page.getByRole("main").getByText(/Ce rendez-vous est passé/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Reprendre le même" })).toBeVisible();
});

test("un lien inconnu répond 404", async ({ page }) => {
  const unknown = `/rendez-vous/${"a".repeat(43)}`;
  for (const path of [unknown, "/rendez-vous/x", `${unknown}/confirmation`, `${unknown}/agenda.ics`]) {
    expect((await page.goto(path))?.status()).toBe(404);
  }
  await expect(page.getByRole("heading", { name: "Cette page n’existe pas" })).toBeVisible();
});

test("accès en un clic à l'espace salon depuis l'accueil", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Voir l’espace salon" }).click();
  await page.getByRole("button", { name: "Entrer comme gérant" }).click();
  await expect(page).toHaveURL(/\/salon$/);
  await expect(page.getByRole("main")).toBeVisible();
});

test("un client n'entre pas dans l'espace salon", async ({ page }) => {
  await enterAs(page, "client");
  await page.goto("/salon");
  await expect(page).toHaveURL(/\/acces-reserve$/);
});

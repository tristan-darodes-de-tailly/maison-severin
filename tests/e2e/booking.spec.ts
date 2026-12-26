import { bookAsGuest, enterAs, expect, fillDetails, JEANNE, pickFirstTime, test, times } from "./support";

test("réservation complète sans compte, depuis l'accueil", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Réserver" }).click();

  await page.getByRole("checkbox", { name: /Coupe homme/ }).check();
  await page.getByRole("checkbox", { name: /Taille de barbe/ }).check();
  await expect(page.getByText("47 €").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Continuer" }).click();

  // Lila ne fait pas les barbes.
  await expect(page.getByRole("radio", { name: /Sans préférence/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Lila/ })).toBeHidden();
  await page.getByRole("radio", { name: /Malo/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();

  const time = await pickFirstTime(page);
  await page.getByRole("button", { name: "Continuer" }).click();

  // Erreurs reliées aux champs, saisie conservée.
  await page.getByRole("textbox", { name: "Prénom" }).fill("Jeanne");
  await page.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("textbox", { name: "Nom", exact: true })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Courriel" })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("textbox", { name: "Prénom" })).toHaveValue("Jeanne");

  await fillDetails(page);
  await page.getByRole("button", { name: "Confirmer" }).click();
  await page.waitForURL(/\/confirmation$/);
  await expect(page.getByRole("heading", { name: "C’est noté, Jeanne." })).toBeVisible();
  await expect(page.getByText(time, { exact: true })).toBeVisible();
  await expect(page.getByText(/^MS-/)).toBeVisible();

  const agenda = page.getByRole("link", { name: "Ajouter à mon agenda" });
  const file = await page.request.get((await agenda.getAttribute("href"))!);
  expect(file.headers()["content-type"]).toContain("text/calendar");
  const stamp = `T${time.replace(":", "")}00`;
  expect(await file.text()).toMatch(new RegExp(`DTSTART;TZID=Europe/Paris:\\d{8}${stamp}`));

  await page.getByRole("link", { name: "Lire le courriel" }).click();
  await expect(page.getByText(JEANNE.Courriel)).toBeVisible();
  const email = page.frameLocator("iframe");
  await expect(email.getByRole("heading", { name: "C’est noté." })).toBeVisible();
  await expect(email.getByText(time, { exact: true })).toBeVisible();
});

test("le retour du navigateur et le rechargement gardent les choix", async ({ page }) => {
  await page.goto("/reserver?prestation=coupe-courte");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("radio", { name: /Nina/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  const time = await pickFirstTime(page);
  await expect(page).toHaveURL(/heure=/);

  await page.reload();
  await expect(page.getByRole("radio", { name: time })).toBeChecked();
  await page.goBack();
  await expect(page.getByRole("radio", { name: /Nina/ })).toBeChecked();
  await page.goBack();
  await expect(page.getByRole("checkbox", { name: /courts ou mi-longs/ })).toBeChecked();
});

test("créneau pris entre-temps : retour à l'heure sans perdre la saisie", async ({ page, browser }) => {
  const query = "prestation=coupe-homme&coiffeur=severin";
  await page.goto(`/reserver?${query}&etape=horaire`);
  const time = await pickFirstTime(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await fillDetails(page);

  // Une autre personne prend la même première heure libre.
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": "203.0.113.9" } });
  const rival = await bookAsGuest(await context.newPage(), query);
  await context.close();
  expect(rival.time).toBe(time);

  await page.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /créneau/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jour et heure" })).toBeVisible();
  await expect(times(page).first()).toBeVisible();
  await expect(page.getByRole("radio", { name: time, exact: true })).toHaveCount(0);

  await pickFirstTime(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  for (const [label, value] of Object.entries(JEANNE)) {
    await expect(page.getByRole("textbox", { name: label, exact: true })).toHaveValue(value);
  }
  await page.getByRole("button", { name: "Confirmer" }).click();
  await page.waitForURL(/\/confirmation$/);
});

test("un client connecté réserve, puis reprend le même rendez-vous", async ({ page }) => {
  await enterAs(page, "client");
  await page.goto("/reserver?prestation=soin&coiffeur=lila&etape=horaire");
  await pickFirstTime(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByText("Camille Vasseur")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Téléphone" })).not.toHaveValue("");
  await page.getByRole("button", { name: "Confirmer" }).click();
  await page.waitForURL(/\/confirmation$/);

  await page.goto("/compte");
  await expect(page.getByText("Soin profond, avec Lila").first()).toBeVisible();
  const again = page.getByRole("link", { name: /Reprendre le même/ }).first();
  await again.click();
  await expect(page.getByRole("heading", { name: "Jour et heure" })).toBeVisible();
  await expect(page).toHaveURL(/prestation=.+&coiffeur=.+&etape=horaire/);
  await pickFirstTime(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Confirmer" }).click();
  await page.waitForURL(/\/confirmation$/);
});

test("tout le parcours se fait au clavier", async ({ page }) => {
  await page.goto("/reserver");
  const focused = page.locator(":focus");
  /** Avance à la tabulation jusqu'à l'élément voulu. */
  const reach = async (name: RegExp) => {
    for (let step = 0; step < 60; step++) {
      await page.keyboard.press("Tab");
      const label = await focused.evaluate((element) => {
        const input = element as HTMLInputElement;
        return element.getAttribute("aria-label") ?? input.labels?.[0]?.innerText ?? element.textContent ?? "";
      });
      if (name.test(label)) return;
    }
    throw new Error(`Inaccessible au clavier : ${name}`);
  };

  await expect(page.getByRole("checkbox").first()).toBeVisible();
  await reach(/Retouche de frange/);
  await page.keyboard.press("Space");
  await reach(/^Continuer/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /coiffeur/i, level: 1 })).toBeVisible();
  await reach(/^Continuer/);
  await page.keyboard.press("Enter");
  await expect(times(page).first()).toBeVisible();
  await reach(/^\d\d:\d\d$/);
  await page.keyboard.press("Space");
  await reach(/^Continuer/);
  await page.keyboard.press("Enter");
  for (const [label, value] of Object.entries(JEANNE)) {
    await reach(new RegExp(`^${label}`));
    await page.keyboard.type(value);
  }
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/confirmation$/);
});

test("un raccourci de catégorie amène au titre et devient actif", async ({ page }) => {
  await page.goto("/reserver");
  const shortcut = page.getByRole("button", { name: "Couleur", exact: true });
  await shortcut.click();
  await expect(shortcut).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { name: "Couleur", exact: true })).toBeInViewport();
});

test("une page ouverte depuis le bas d'une autre s'affiche par le haut", async ({ page }) => {
  await enterAs(page, "client");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.getByRole("link", { name: /Reprendre le même/ }).last().click();
  await expect(page.getByRole("heading", { name: "Jour et heure" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

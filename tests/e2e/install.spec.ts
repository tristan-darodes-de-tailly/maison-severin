import { expect, test } from "./support";

test.use({ serviceWorkers: "allow" });

test("application installable, avec une page hors ligne", async ({ page, context }) => {
  await page.goto("/");
  // Sans « cover », les barres du bas ignorent la zone de sécurité de l'iPhone.
  await expect(page.locator("meta[name=viewport]")).toHaveAttribute("content", /viewport-fit=cover/);
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Maison Séverin", display: "standalone" });
  for (const { src } of manifest.icons) {
    expect((await page.request.get(src)).headers()["content-type"]).toBe("image/png");
  }

  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.goto("/reserver");
  await expect(page.getByRole("heading", { name: "Pas de réseau" })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("checkbox").first()).toBeVisible();
});

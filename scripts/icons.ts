/** Icônes PNG de l'application installée, tirées de `src/app/icon.svg` : `npm run icons`. */
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const emblem = await readFile("src/app/icon.svg", "utf8");
/** Fond jusqu'aux bords : le système découpe lui-même la forme. */
const fullBleed = emblem.replace(' rx="7"', "");
/** Dessin réduit pour tenir dans la zone sûre, un cercle de 80 % du côté. */
const maskable = fullBleed.replace(
  /<g transform="[^"]*"/,
  '<g transform="translate(7.55 8.4) scale(.626)"',
);

const ICONS = [
  { path: "public/icons/icone-192.png", size: 192, svg: emblem },
  { path: "public/icons/icone-512.png", size: 512, svg: emblem },
  { path: "public/icons/icone-adaptable-512.png", size: 512, svg: maskable },
  { path: "src/app/apple-icon.png", size: 180, svg: fullBleed },
];

await mkdir("public/icons", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const { path, size, svg } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
    await page.screenshot({ path, omitBackground: true });
    await page.close();
    console.log(path);
  }
} finally {
  await browser.close();
}

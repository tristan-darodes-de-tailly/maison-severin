/*
 * Sans réseau, montre la page hors ligne à la place de l'erreur du navigateur.
 * Rien d'autre n'est mis en mémoire : les créneaux doivent être à jour, et les
 * pages d'un compte n'ont pas à rester sur l'appareil.
 */
const CACHE = "hors-ligne-v1";
const OFFLINE_PAGE = "/hors-ligne.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(async () => (await caches.match(OFFLINE_PAGE)) ?? Response.error()),
  );
});

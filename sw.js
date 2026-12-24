// Permite instalar la agenda, abrirla sin internet y mostrar notificaciones
const CACHE = "mi-agenda-v5";
const ARCHIVOS = ["./", "index.html", "estilos.css", "app.js", "fondo.png", "manifest.json", "icono-192.png", "icono-512.png"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(ARCHIVOS.map((a) => c.add(a)))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith("mi-agenda-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero internet; si no hay, usa la copia guardada
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copia = r.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia)));
        }
        return r;
      })
      .catch(async () => (await caches.match(e.request)) || Response.error())
  );
});

// Al tocar la notificación se abre la agenda
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window" }).then((v) => (v.length ? v[0].focus() : self.clients.openWindow("./")))
  );
});

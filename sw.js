/* =========================================================
   Service worker: deixa o observatório abrir rápido e funcionar
   com internet fraca, como um app.
   - Arquivos do próprio site: tenta a internet primeiro (sempre a versão
     mais nova) e só usa a cópia guardada se a internet falhar.
   - Bibliotecas e fontes com versão fixa (unpkg, Google Fonts): usa a cópia
     guardada, porque elas não mudam.
   - Banco de dados (Supabase), mapa de fundo e contador: nunca guarda.
   Para forçar todo mundo a limpar a cópia guardada, troque o número abaixo.
   ========================================================= */
const VERSAO = "dj-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSAO) await caches.delete(k);
    await self.clients.claim();
  })());
});

const FIXOS = ["https://unpkg.com/", "https://fonts.googleapis.com/", "https://fonts.gstatic.com/"];

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = req.url;

  if (FIXOS.some(p => url.startsWith(p))) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSAO);
      const guardado = await cache.match(req);
      if (guardado) return guardado;
      const resp = await fetch(req);
      if (resp.ok || resp.type === "opaque") cache.put(req, resp.clone());
      return resp;
    })());
    return;
  }

  if (new URL(url).origin !== self.location.origin) return;  // Supabase, mapa, contador: direto

  e.respondWith((async () => {
    const cache = await caches.open(VERSAO);
    try {
      const resp = await fetch(req);
      if (resp.ok) cache.put(req, resp.clone());
      return resp;
    } catch (erro) {
      const guardado = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
      if (guardado) return guardado;
      throw erro;
    }
  })());
});

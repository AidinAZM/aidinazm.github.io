// Keep only one complete, public homepage. Never intercept forms, assets or API traffic.
const CACHE = "portfolio-home-v1";
const HOME = new URL("/", self.location.origin).href;

async function refresh(request, cacheMode = "no-cache") {
  const response = await fetch(request, { cache: cacheMode });
  if (!response.ok || response.redirected ||
      !response.headers.get("content-type")?.includes("text/html")) return response;

  // A connection can stall after HTTP 200. Only cache a complete portfolio.
  const html = await response.clone().text();
  if (html.includes('id="home"') && html.includes('id="contact"') &&
      html.includes("</html>")) {
    try {
      const cache = await caches.open(CACHE);
      await cache.put(HOME, response.clone());
    } catch {
      // Storage may be disabled or full. The network response is still usable.
    }
  }
  return response;
}

self.addEventListener("install", event => {
  // Reuse the initial navigation response from the browser cache when possible.
  event.waitUntil(refresh(HOME, "force-cache").catch(() => undefined));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET" || request.url !== HOME) return;

  const network = refresh(request);
  event.waitUntil(network.catch(() => undefined));
  event.respondWith((async () => {
    const cached = await caches.match(HOME, { cacheName: CACHE }).catch(() => null);
    if (!cached) return network;
    // Prefer the latest deploy, but bound the wait on slow connections.
    return Promise.race([
      network.then(response => response.status >= 500 ? cached : response, () => cached),
      new Promise(resolve => setTimeout(() => resolve(cached), 1800)),
    ]);
  })());
});

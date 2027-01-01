/* Ping World service worker.
 * Cache only immutable same-origin shell assets. Never cache API responses,
 * authenticated page HTML, form submissions, or user-specific remote data.
 */
const STATIC_CACHE = "pw-static-v3";
const OFFLINE_CACHE = "pw-offline-v1";
const OFFLINE_URL = "/offline.html";
const MAX_STATIC_ENTRIES = 500;

const STATIC_PREFIXES = ["/_next/static/", "/images/", "/fonts/", "/pdfjs/"];
const STATIC_PATHS = new Set(["/manifest.webmanifest", "/favicon.ico", "/pdf.worker.min.mjs"]);

/** Return true only for safe, same-origin static GET requests. */
function isCacheableStaticRequest(request, url) {
  return request.method === "GET"
    && url.origin === self.location.origin
    && !url.searchParams.has("_rsc")
    && (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
      || STATIC_PATHS.has(url.pathname));
}

/** Keep the static cache bounded so long-lived installations do not grow forever. */
async function trimStaticCache(cache) {
  const requests = await cache.keys();
  const excess = requests.length - MAX_STATIC_ENTRIES;
  if (excess <= 0) return;
  await Promise.all(requests.slice(0, excess).map((request) => cache.delete(request)));
}

/** Cache-first is safe here because Next static chunks are content-hashed. */
async function cacheStaticAsset(request) {
  let cache = null;
  let cached = null;
  try {
    cache = await caches.open(STATIC_CACHE);
    cached = await cache.match(request);
  } catch {
    // Cache storage can be unavailable or full; the network remains usable.
  }
  if (cached) return cached;

  try {
    const response = await fetch(request);
    const cacheControl = response.headers.get("Cache-Control") || "";
    const responseUrl = response.url ? new URL(response.url) : null;
    const safeResponse = response.ok
      && response.type !== "opaque"
      && !/\b(?:private|no-store)\b/i.test(cacheControl)
      && (!responseUrl || responseUrl.origin === self.location.origin);

    if (cache && safeResponse) {
      try {
        await cache.put(request, response.clone());
        await trimStaticCache(cache);
      } catch {
        // A quota/write failure must never turn a successful network response into an error.
      }
    }
    return response;
  } catch {
    if (cached) return cached;
    return new Response("", {
      status: 504,
      statusText: "Static asset unavailable offline",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

/** Accept only an internal same-origin path for notification navigation. */
function safeInternalPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }
  try {
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin
      ? url.pathname + url.search + url.hash
      : "/";
  } catch {
    return "/";
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // A cache API or network failure must not prevent worker installation.
    try {
      const cache = await caches.open(OFFLINE_CACHE);
      await cache.add(OFFLINE_URL);
    } catch {
      // The fallback becomes available after the next successful visit.
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter((key) =>
          (key.startsWith("pw-static-") && key !== STATIC_CACHE)
          || (key.startsWith("pw-offline-") && key !== OFFLINE_CACHE))
        .map((key) => caches.delete(key)));
    } catch {
      // Cache cleanup is best-effort; claiming clients is still important.
    }
    await self.clients.claim();
  })());
});

// The page asks an update to activate only after the user chooses Reload.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "PW_SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (!request || request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Never cache navigations: authenticated HTML and server-rendered data can
  // contain private account information. Use the offline page only on failure.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        try {
          const fallback = await caches.match(OFFLINE_URL);
          if (fallback) return fallback;
        } catch {
          // Fall through to the minimal response if cache storage is unavailable.
        }
        return new Response(
          "Ping World is offline. Reconnect and try again.",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } },
        );
      }
    })());
    return;
  }

  if (isCacheableStaticRequest(request, url)) {
    event.respondWith(cacheStaticAsset(request));
  }
});

/* Push notifications share this worker with the offline cache layer. */
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = typeof payload.title === "string"
    ? payload.title.slice(0, 120)
    : "Ping World";
  const body = typeof payload.body === "string"
    ? payload.body.slice(0, 500)
    : "You have a new notification.";
  const url = safeInternalPath(payload.url);

  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/images/logo.png",
    badge: "/images/logo.png",
    tag: typeof payload.tag === "string"
      ? payload.tag.slice(0, 100)
      : "pingworld-notification",
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeInternalPath(event.notification.data && event.notification.data.url);

  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    const existing = clients.find((client) => {
      try {
        return new URL(client.url).origin === self.location.origin;
      } catch {
        return false;
      }
    });

    if (existing) {
      try {
        await existing.navigate(url);
        await existing.focus();
        return;
      } catch {
        // Open a new same-origin window if the existing client cannot navigate.
      }
    }
    await self.clients.openWindow(url);
  })());
});

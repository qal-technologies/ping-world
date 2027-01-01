import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://ping-world.test";

function createWorker(fetchImpl, { failCacheOpen = false, failCachePut = false } = {}) {
  const listeners = new Map();
  const stores = new Map();

  const keyFor = (request) => new URL(
    typeof request === "string" ? request : request.url,
    origin,
  ).href;

  const caches = {
    async open(name) {
      if (failCacheOpen) throw new Error("Cache storage unavailable");
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async match(request) {
          return entries.get(keyFor(request))?.clone() ?? null;
        },
        async put(request, response) {
          if (failCachePut) throw new Error("Cache quota exceeded");
          entries.set(keyFor(request), response.clone());
        },
        async add(request) {
          const response = await fetchImpl(new Request(keyFor(request)));
          if (!response.ok) throw new Error("Precache request failed");
          entries.set(keyFor(request), response.clone());
        },
        async keys() {
          return [...entries.keys()].map((url) => new Request(url));
        },
        async delete(request) {
          return entries.delete(keyFor(request));
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name) {
      return stores.delete(name);
    },
    async match(request) {
      for (const entries of stores.values()) {
        const response = entries.get(keyFor(request));
        if (response) return response.clone();
      }
      return null;
    },
  };

  const self = {
    location: { origin },
    registration: { showNotification: async () => undefined },
    clients: {
      claim: async () => undefined,
      matchAll: async () => [],
      openWindow: async () => undefined,
    },
    skipWaiting: async () => undefined,
    addEventListener(type, listener) {
      const current = listeners.get(type) ?? [];
      current.push(listener);
      listeners.set(type, current);
    },
  };

  vm.runInNewContext(source, {
    self,
    caches,
    fetch: fetchImpl,
    URL,
    Request,
    Response,
    Promise,
    console,
    Date,
  });

  return { listeners, stores };
}

function dispatchFetch(listener, request) {
  let responsePromise;
  listener({
    request,
    respondWith(promise) {
      responsePromise = Promise.resolve(promise);
    },
  });
  return responsePromise;
}

test("caches same-origin immutable assets and reuses the cached response", async () => {
  let fetchCount = 0;
  const worker = createWorker(async () => {
    fetchCount += 1;
    return new Response(`asset-${fetchCount}`, {
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    });
  });
  const listener = worker.listeners.get("fetch")[0];
  const request = {
    method: "GET",
    mode: "cors",
    url: `${origin}/_next/static/chunks/app.js`,
  };

  const first = await dispatchFetch(listener, request);
  assert.equal(await first.text(), "asset-1");
  const second = await dispatchFetch(listener, request);
  assert.equal(await second.text(), "asset-1");
  assert.equal(fetchCount, 1);

  const workerRequest = {
    method: "GET",
    mode: "cors",
    url: `${origin}/pdf.worker.min.mjs`,
  };
  const workerFirst = await dispatchFetch(listener, workerRequest);
  assert.equal(await workerFirst.text(), "asset-2");
  const workerSecond = await dispatchFetch(listener, workerRequest);
  assert.equal(await workerSecond.text(), "asset-2");
  assert.equal(fetchCount, 2);

  const wasmRequest = {
    method: "GET",
    mode: "cors",
    url: `${origin}/pdfjs/wasm/openjpeg.wasm`,
  };
  const wasmFirst = await dispatchFetch(listener, wasmRequest);
  assert.equal(await wasmFirst.text(), "asset-3");
  const wasmSecond = await dispatchFetch(listener, wasmRequest);
  assert.equal(await wasmSecond.text(), "asset-3");
  assert.equal(fetchCount, 3);
});

test("cache storage failures do not block successful static network responses", async () => {
  const request = {
    method: "GET",
    mode: "cors",
    url: `${origin}/_next/static/chunks/app.js`,
  };

  for (const options of [{ failCacheOpen: true }, { failCachePut: true }]) {
    const worker = createWorker(async () => new Response("network asset"), options);
    const response = await dispatchFetch(worker.listeners.get("fetch")[0], request);
    assert.equal(await response.text(), "network asset");
  }
});

test("does not intercept API requests, writes, or cross-origin assets", () => {
  const worker = createWorker(async () => new Response("network"));
  const listener = worker.listeners.get("fetch")[0];

  assert.equal(dispatchFetch(listener, {
    method: "GET",
    mode: "cors",
    url: `${origin}/api/account`,
  }), undefined);
  assert.equal(dispatchFetch(listener, {
    method: "POST",
    mode: "cors",
    url: `${origin}/_next/static/chunks/app.js`,
  }), undefined);
  assert.equal(dispatchFetch(listener, {
    method: "GET",
    mode: "cors",
    url: "https://cdn.example.test/app.js",
  }), undefined);
});

test("uses the precached offline document only when a navigation request fails", async () => {
  let online = true;
  const worker = createWorker(async (request) => {
    const url = typeof request === "string" ? request : request.url;
    if (!online) throw new Error("offline");
    if (url.endsWith("/offline.html")) return new Response("offline fallback");
    return new Response("online page");
  });

  let installPromise;
  worker.listeners.get("install")[0]({
    waitUntil(promise) {
      installPromise = promise;
    },
  });
  await installPromise;

  online = false;
  const response = await dispatchFetch(worker.listeners.get("fetch")[0], {
    method: "GET",
    mode: "navigate",
    url: `${origin}/account`,
  });
  assert.equal(await response.text(), "offline fallback");
});

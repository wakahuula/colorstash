// Color Stash service worker: one complete version, served from cache.
//
// Bump VERSION whenever a precached file changes. tests/precache.test.js checks
// that the list below matches what is on disk.
const VERSION = "v14";
const CACHE_NAME = `colorstash-${VERSION}`;

const PRECACHE_URLS = [
  "./index.html",
  "./manifest.json",
  "./src/app/app.css",
  "./src/app/color.js",
  "./src/app/hexle-puzzle.js",
  "./src/app/hexle.js",
  "./src/app/image-palette.js",
  "./src/app/main.js",
  "./src/app/palette.js",
  "./src/app/quantize.js",
  "./src/app/stash.js",
  "./src/app/ui.js",
  "./src/assets/fonts/jetbrains-mono-latin.woff2",
  "./src/assets/icons/apple-touch-icon.png",
  "./src/assets/icons/icon-192.png",
  "./src/assets/icons/icon-512.png",
];

// The share target: phones POST a shared image to a URL that does not exist. The
// worker parks the file in this cache and image-palette.js picks it up.
const SHARE_CACHE = "colorstash-share";
const SHARE_IMAGE_KEY = "/__shared-image";

// All or nothing. If one file is missing the install fails and the previous version
// keeps running, which beats serving half of two versions. "reload" skips the HTTP
// cache, which may still hold files from the last deploy.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: "reload" }))))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        // Other apps on the same origin keep their caches, and so does a shared image in flight.
        .filter((key) => key.startsWith("colorstash-") && key !== CACHE_NAME && key !== SHARE_CACHE)
        .map((key) => caches.delete(key))
    ))
  );
});

// Sent by the page once the user accepts the update. The page reloads right after.
self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

async function handleShareTarget(request) {
  try {
    const file = (await request.formData()).get("media");
    if (file && typeof file.arrayBuffer === "function") {
      const cache = await caches.open(SHARE_CACHE);
      await cache.put(SHARE_IMAGE_KEY, new Response(file, {
        headers: { "Content-Type": file.type || "image/png" },
      }));
    }
  } catch {
    // Nothing usable was shared. Open the app anyway.
  }
  return Response.redirect("./", 303);
}

// Pages and assets come from the same cache, so they always belong together.
async function fromCache(request, isAppShell) {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(isAppShell ? "./index.html" : request)) || fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method === "POST" && url.pathname.endsWith("__share-target")) {
    event.respondWith(handleShareTarget(request));
    return;
  }
  if (request.method !== "GET") return;

  const scope = new URL(self.registration.scope).pathname;
  const isAppShell = url.pathname === scope || url.pathname === `${scope}index.html`;
  event.respondWith(fromCache(request, isAppShell));
});

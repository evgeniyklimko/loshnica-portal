const CACHE_PREFIX = "loshnica-public-";
const CACHE_NAME = CACHE_PREFIX + "v61";
const OFFLINE_URL = "/offline/";
const SHELL_URLS = [OFFLINE_URL, "/assets/site.css?v=20270102-22", "/assets/account-menu.css?v=20270102-10", "/assets/account-menu.js?v=20270102-10", "/assets/weather.js?v=20270102-5", "/assets/app-icon.svg", "/assets/apple-touch-icon.png", "/manifest.webmanifest", "/assets/icons/home.svg", "/assets/icons/news.svg", "/assets/icons/car.svg", "/assets/icons/announcement.svg", "/assets/icons/more.svg", "/assets/icons/history.svg", "/assets/icons/people.svg", "/assets/icons/handshake.svg", "/assets/icons/compass.svg", "/assets/icons/services.svg", "/assets/jobs-illustration.svg", "/assets/announcements-illustration.svg", "/assets/news-illustration.svg", "/assets/history-illustration.svg", "/assets/icons/bell.svg", "/assets/icons/user.svg", "/assets/weather/sunny.svg", "/assets/weather/cloudy.svg", "/assets/weather/rain.svg", "/assets/weather/storm.svg", "/assets/weather/snow.svg", "/assets/weather/sleet.svg", "/assets/weather/fog.svg", "/assets/weather/night.svg"];

function isPrivatePath(pathname) {
  return ["/api/", "/admin", "/moderation", "/moderator", "/owner", "/submit", "/rides", "/account", "/profile", "/auth", "/notifications"]
    .some(prefix => pathname === prefix || pathname.startsWith(prefix + "/"));
}
function mayCache(response) {
  if (!response || !response.ok || response.type !== "basic" || response.redirected) return false;
  const control = response.headers.get("Cache-Control") || "";
  return !/private|no-store|no-cache/i.test(control);
}
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isPrivatePath(url.pathname)) return;
  if (request.mode === "navigate") {
    if (url.search) return;
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (mayCache(response)) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return await caches.match(request) || await caches.match(OFFLINE_URL) || Response.error();
      }
    })());
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request).then(response => {
        if (mayCache(response)) cache.put(request, response.clone());
        return response;
      }).catch(() => null);
      return cached || await network || Response.error();
    })());
  }
});

/* US-10.1: service worker tối giản, an toàn cho dữ liệu người dùng.
 * - Precache vỏ ứng dụng (offline page, icon, manifest).
 * - /_next/static/*: cache-first (có hash trong tên file).
 * - Điều hướng: network-first, lỗi mạng → /offline.
 * - TUYỆT ĐỐI không cache /api/* (điểm, Xu, phiên) để không bao giờ phục vụ dữ liệu cũ/của người khác.
 * - Cập nhật: SW mới ở trạng thái "waiting"; chỉ kích hoạt khi người dùng bấm "Cập nhật" (postMessage SKIP_WAITING).
 */
const VERSION = "lucy-sw-v3";
const SHELL = ["/offline", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL))); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // không đụng vào API
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/art/")) {
    e.respondWith(caches.open(VERSION).then(async (c) => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("/offline").then((r) => r || new Response("Offline", { status: 503 }))));
  }
});

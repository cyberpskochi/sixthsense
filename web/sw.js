/* SIXTH SENSE service worker — makes the site installable as an app (Chrome "Install app" and the Android app).
   It stores nothing. Every opening goes to the network, so the newest version is always used; when there is no
   connection it shows a short "no internet" screen instead of the browser's error page.
   Case data never passes through here: it stays in the encrypted vault of the browser.                          */
const OFFLINE = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SIXTH SENSE</title>' +
  '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020912;color:#dff6ff;font-family:system-ui,sans-serif;text-align:center">' +
  '<div style="padding:32px"><div style="font-size:26px;font-weight:700;letter-spacing:.12em;color:#00e5ff">SIXTH SENSE</div>' +
  '<p style="font-size:17px;margin:18px 0 6px">No internet connection.</p><p style="color:#8aa3b8;margin:0 0 22px">Connect to mobile data or Wi-Fi, then try again.</p>' +
  '<button onclick="location.reload()" style="font-size:16px;padding:12px 26px;border-radius:10px;border:1px solid #00e5ff;background:#06263a;color:#fff">Try again</button></div></body></html>';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || r.mode !== 'navigate') return; // only page openings; everything else goes straight to the network
  e.respondWith(fetch(r).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })));
});

importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
/* Derek News cached shell (Dec 16, 2026) — merged into the OneSignal
   worker because a scope can only have ONE service worker; push above
   is untouched. Goal: home-screen launches paint instantly instead of
   a ~2s blank/blurred splash while ~915KB of HTML re-downloads.
   Strategy: navigation = network-first with a 700ms race — fresh page
   when the network is fast, cached shell the moment it isn't (cache
   still updates in the background, so the next launch is current).
   Same-origin static assets (images/icons/manifest) = stale-while-
   revalidate. Data JSON and cross-origin APIs are never cached. */
var DN_CACHE = "dn-shell-v1";
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k.indexOf("dn-shell-") === 0 && k !== DN_CACHE ? caches.delete(k) : null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/dereknews/") !== 0) return;
  var isNav = req.mode === "navigate" || /\/dereknews\/(index\.html)?$/.test(url.pathname);
  var isStatic = /\.(png|jpe?g|webp|svg|ico|css|js|woff2?)$/i.test(url.pathname) ||
                 /manifest\.json$/.test(url.pathname);
  if (!isNav && !isStatic) return;
  if (isNav) {
    var network = fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(DN_CACHE).then(function (c) { c.put("/dereknews/", copy); });
      }
      return res;
    });
    e.respondWith(
      caches.match("/dereknews/").then(function (cached) {
        if (!cached) return network;
        return Promise.race([
          network.catch(function () { return cached; }),
          new Promise(function (resolve) {
            setTimeout(function () { resolve(cached); }, 700);
          })
        ]);
      })
    );
    e.waitUntil(network.catch(function () {}));
    return;
  }
  e.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(DN_CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});

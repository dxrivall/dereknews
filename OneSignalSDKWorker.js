importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
/* Derek News cached shell v2 (Dec 16, 2026): cache-FIRST navigation.
   v1 raced network vs cache with a 700ms timer, guaranteeing a ~0.7s+
   splash whenever network was slower, and could serve stale shell.
   Now: cached shell returns immediately, fresh copy caches in
   background for next launch. Assets stale-while-revalidate.
   Data JSON / cross-origin APIs never cached. Push above untouched. */
var DN_CACHE="dn-shell-v184";
var SHELL=["/dereknews/","/dereknews/dn.css?v=105","/dereknews/dn.js?v=126","/dereknews/manifest.json","/dereknews/icon-192.png"];
self.addEventListener("install",function(e){
  e.waitUntil(caches.open(DN_CACHE).then(function(c){return c.addAll(SHELL).catch(function(){});}).then(function(){return self.skipWaiting();}));
});
self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){return k.indexOf("dn-shell-")===0&&k!==DN_CACHE?caches.delete(k):null;}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener("fetch",function(e){
  var req=e.request;if(req.method!=="GET")return;
  var url;try{url=new URL(req.url);}catch(err){return;}
  if(url.origin!==self.location.origin)return;
  if(url.pathname.indexOf("/dereknews/")!==0)return;
  var isNav=/\/dereknews\/(index\.html)?$/.test(url.pathname);
  if(req.mode==="navigate"&&!isNav)return; /* other pages (geo-test, archives) load as themselves, never the cached shell */
  var isStatic=/\.(png|jpe?g|webp|svg|ico|css|js|woff2?)$/i.test(url.pathname)||/manifest\.json$/.test(url.pathname);
  if(!isNav&&!isStatic)return;
  var key=isNav?"/dereknews/":req;
  e.respondWith(caches.match(key).then(function(cached){
    var network=fetch(req,{cache:"no-store"}).then(function(res){
      if(res&&res.ok){var copy=res.clone();caches.open(DN_CACHE).then(function(c){c.put(key,copy);});}
      return res;
    }).catch(function(){return cached;});
    e.waitUntil(network.catch(function(){}));
    if(!isNav)return cached||network;
    /* Navigation: fresh page first so updates actually land; cached shell only if network is slow/down. */
    return Promise.race([network,new Promise(function(resolve){setTimeout(function(){resolve(cached);},1500);})]).then(function(res){return res||network;});
  }));
});

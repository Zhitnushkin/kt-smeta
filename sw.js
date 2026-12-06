const PREFIX='kt-',V=PREFIX+'v2';
const FILES=['./','index.html','xlsx-export.js','jszip.min.js','template.json','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
// Удаляем только свои старые кэши (kt-*), чужие не трогаем.
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIX)&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Самовосстановление: если офлайн-кэш кто-то очистил, при первом открытии с интернетом он собирается заново.
let healing=null;
const heal=c=>healing||(healing=c.keys().then(ks=>ks.length>=FILES.length?0:c.addAll(FILES)).catch(()=>{}).finally(()=>{healing=null}));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(caches.open(V).then(async c=>{
    const hit=await c.match(e.request,{ignoreSearch:true});
    if(e.request.mode==='navigate')e.waitUntil(heal(c));
    const net=fetch(e.request).then(r=>{if(r.ok&&new URL(e.request.url).origin===location.origin)c.put(e.request,r.clone());return r}).catch(()=>hit);
    return hit||net;
  }));
});

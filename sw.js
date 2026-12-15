const C='prompter-app-1',CORE=['./','index.html','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('prompter-app-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin)return;
 if(/\/(vosk\.js|model\.bin)$/.test(u.pathname))e.respondWith(caches.match(u.href).then(h=>h||fetch(r).then(n=>{if(n.ok&&u.pathname.endsWith('.js')){const k=n.clone();caches.open('prompter-voice').then(c=>c.put(u.href,k))}return n})));
 else e.respondWith(fetch(r).then(n=>{if(n.ok){const k=n.clone();caches.open(C).then(c=>c.put(r,k))}return n}).catch(()=>caches.match(r,{ignoreSearch:true})))});

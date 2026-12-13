const version='manjuan-air-v1.1.0';
const files=['index.html','style.css','main.js','folders.js','reader.js','storage.js','sample.pdf','lib/pdf.js','lib/worker.js','lib/assets.json','cat.svg','icon.svg','icon.png','app.webmanifest'];
const url=f=>new URL(f,self.registration.scope).href;
async function prepare(){
 const cache=await caches.open(version);
 const pending=files.slice();
 async function load(){
  while(pending.length){
   const f=pending.shift();
   if(await cache.match(url(f)))continue;
   for(let attempt=0;attempt<2;attempt++){
    try{
     const response=await fetch(url(f)+'?v='+version,{cache:'no-store',credentials:'same-origin'});
     if(!response.ok || response.redirected || (f!=='index.html'&&response.headers.get('content-type')?.includes('text/html')))throw Error(f);
     await cache.put(url(f),response);
     break;
    }catch(error){if(attempt)throw error}
   }
  }
 }
 await Promise.all([load(),load(),load()]);
}
self.addEventListener('install',e=>e.waitUntil(prepare().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('manjuan-air-')&&key!==version)await caches.delete(key);
 await clients.claim();
})()));
self.addEventListener('message',e=>{if(e.data==='check')e.waitUntil(prepare().then(()=>e.ports[0].postMessage(version),()=>e.ports[0].postMessage('')))});
self.addEventListener('fetch',e=>{
 const req=e.request, u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==location.origin)return;
 const path=u.pathname===new URL(self.registration.scope).pathname?'index.html':files.find(f=>url(f)===u.origin+u.pathname);
 if(path)e.respondWith(caches.open(version).then(async cache=>(await cache.match(url(path)))||fetch(req)));
});

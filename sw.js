self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));// Cache des visuels (Supabase Storage) : chaque image n'est téléchargée qu'une fois, même si son lien signé change.
const MC='qg-medias-v1';
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;let u;try{u=new URL(r.url)}catch(_){return}
 const m=/\/storage\/v1\/object\/(?:sign|public)\/medias\/([^/?#]+)/.exec(u.pathname);if(!m)return;
 const key='https://qg-cache.local/medias/'+m[1];const rg=r.headers.get('range');
 e.respondWith((async()=>{const c=await caches.open(MC);let hit=await c.match(key);
  if(!hit){let net;try{net=await fetch(r.url,{mode:'cors',credentials:'omit'})}catch(_){return fetch(r)}
   if(!net.ok||net.status!==200)return rg?fetch(r):net;
   const len=+net.headers.get('content-length')||0;if(len>60e6)return rg?fetch(r):net;
   try{await c.put(key,net.clone())}catch(_){}hit=net}
  if(!rg)return hit;
  const b=await hit.clone().blob();const mm=/bytes=(\d*)-(\d*)/.exec(rg)||[];let a=mm[1]===''||mm[1]===undefined?0:+mm[1];let z=mm[2]?+mm[2]:b.size-1;if(mm[1]===''&&mm[2]){a=Math.max(0,b.size-+mm[2]);z=b.size-1}
  z=Math.min(z,b.size-1);return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':hit.headers.get('content-type')||b.type,'Content-Range':`bytes ${a}-${z}/${b.size}`,'Content-Length':String(z-a+1),'Accept-Ranges':'bytes'}})})())});
const full=u=>{const s=self.registration.scope;if(!u||u==='/')return s;if(u.startsWith('#'))return s+u;return u};
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(_){d={titre:'QG Léa',texte:e.data&&e.data.text()}}e.waitUntil(self.registration.showNotification(d.titre||'QG Léa',{body:d.texte||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag,data:{url:full(d.url)}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||self.registration.scope;
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const c=L.find(x=>x.url.startsWith(self.registration.scope));if(c){return c.focus().then(()=>c.navigate?c.navigate(url):c.postMessage({qgGo:url}))}return clients.openWindow(url)}))});

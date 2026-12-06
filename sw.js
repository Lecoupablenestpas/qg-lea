self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',()=>{});
const full=u=>{const s=self.registration.scope;if(!u||u==='/')return s;if(u.startsWith('#'))return s+u;return u};
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(_){d={titre:'QG Léa',texte:e.data&&e.data.text()}}e.waitUntil(self.registration.showNotification(d.titre||'QG Léa',{body:d.texte||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag,data:{url:full(d.url)}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||self.registration.scope;
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const c=L.find(x=>x.url.startsWith(self.registration.scope));if(c){return c.focus().then(()=>c.navigate?c.navigate(url):c.postMessage({qgGo:url}))}return clients.openWindow(url)}))});

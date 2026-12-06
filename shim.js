/* QG Léa — pont Supabase : remplace les services Claude (db, assets, downloads, user) */
(function(){
const SB_URL="https://xeldnphplqwotisfccky.supabase.co", SB_KEY="sb_publishable_VbF-8W-uE0Dnch_q4g_b0g_Gtcm95f3";
const sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
window.__sb=sb;
let ready,readyRes;ready=new Promise(r=>readyRes=r);window.__ready=ready;
/* ---------- connexion ---------- */
function loginUI(){const o=document.createElement("div");o.id="qg-login";o.innerHTML=`<div class="ql-card"><div class="ql-logo">LE QG.</div><p>Connecte-toi pour ouvrir le QG.</p>
<input id="ql-e" type="email" placeholder="E-mail" autocomplete="username"><input id="ql-p" type="password" placeholder="Mot de passe" autocomplete="current-password">
<button id="ql-b">Se connecter</button><div id="ql-m"></div></div>`;document.body.appendChild(o);
 const go=async()=>{const m=document.getElementById("ql-m");m.textContent="Connexion…";const{error}=await sb.auth.signInWithPassword({email:document.getElementById("ql-e").value.trim(),password:document.getElementById("ql-p").value});
  if(error){m.textContent="E-mail ou mot de passe incorrect.";return}o.remove();readyRes(true)};
 document.getElementById("ql-b").onclick=go;document.getElementById("ql-p").onkeydown=e=>{if(e.key==="Enter")go()}}
sb.auth.getSession().then(({data})=>{if(data&&data.session)readyRes(true);else if(document.body)loginUI();else document.addEventListener("DOMContentLoaded",loginUI)});
window.qgLogout=async()=>{await sb.auth.signOut();location.reload()};
/* ---------- base de données ---------- */
const split=p=>{const i=p.indexOf("/");return[p.slice(0,i),p.slice(i+1)]};
const L={coll:{},doc:{}};const CACHE={};
const snapColl=c=>{const m=CACHE[c]||{};return{docs:Object.keys(m).map(id=>({id,data:()=>m[id]}))}};
const snapDoc=p=>{const[c,id]=split(p);const v=(CACHE[c]||{})[id];return{id,exists:!!v,data:()=>v||null}};
function emit(c,id){(L.coll[c]||[]).forEach(cb=>{try{cb(snapColl(c))}catch(e){console.error(e)}});(L.doc[c+"/"+id]||[]).forEach(cb=>{try{cb(snapDoc(c+"/"+id))}catch(e){console.error(e)}})}
const loaded={};
/* resynchronise toutes les collections quand on revient sur l'appli (iOS coupe le temps réel en arrière-plan) */
let hiddenAt=0;document.addEventListener("visibilitychange",async()=>{if(document.visibilityState!=="visible"){hiddenAt=Date.now();return}if(!hiddenAt||Date.now()-hiddenAt<20000)return;hiddenAt=0;
 for(const c of Object.keys(loaded)){try{delete loaded[c];await loadColl(c);(L.coll[c]||[]).forEach(cb=>{try{cb(snapColl(c))}catch(e){}});Object.keys(L.doc).filter(k=>k.startsWith(c+"/")).forEach(k=>(L.doc[k]||[]).forEach(cb=>{try{cb(snapDoc(k))}catch(e){}}))}catch(e){console.error(e)}}
 try{if(chan){sb.removeChannel(chan);chan=null;realtime()}}catch(e){}});
async function loadColl(c){if(loaded[c])return loaded[c];loaded[c]=(async()=>{const{data,error}=await sb.from("docs").select("id,data").eq("collection",c);if(error)throw error;CACHE[c]={};(data||[]).forEach(r=>CACHE[c][r.id]=r.data)})();return loaded[c]}
let chan=null;function realtime(){if(chan)return;chan=sb.channel("qg-docs").on("postgres_changes",{event:"*",schema:"public",table:"docs"},pl=>{const r=pl.new&&pl.new.collection?pl.new:pl.old;if(!r||!r.collection)return;const c=r.collection;if(!CACHE[c])return;
 if(pl.eventType==="DELETE")delete CACHE[c][r.id];else CACHE[c][r.id]=pl.new.data;emit(c,r.id)}).subscribe()}
async function getOne(c,id){const{data,error}=await sb.from("docs").select("data").eq("collection",c).eq("id",id).maybeSingle();if(error)throw error;return data?data.data:null}
async function put(c,id,data){const{error}=await sb.from("docs").upsert({collection:c,id,data},{onConflict:"collection,id"});if(error)throw error;(CACHE[c]=CACHE[c]||{})[id]=data;emit(c,id)}
function docRef(path){const[c,id]=split(path);return{
 onSnapshot(cb){(L.doc[path]=L.doc[path]||[]).push(cb);realtime();loadColl(c).then(()=>cb(snapDoc(path))).catch(e=>console.error(e));return()=>{}},
 async get(){return{data:()=>getOne(c,id)}},
 async set(d,opt){const old=opt&&opt.merge?(await getOne(c,id)||{}):{};await put(c,id,Object.assign({},old,d))},
 async update(d){const old=await getOne(c,id);if(!old)throw new Error("not-found");await put(c,id,Object.assign({},old,d))},
 async delete(){const{error}=await sb.from("docs").delete().eq("collection",c).eq("id",id);if(error)throw error;if(CACHE[c])delete CACHE[c][id];emit(c,id)}}}
const db={collection(c){return{onSnapshot(cb){(L.coll[c]=L.coll[c]||[]).push(cb);realtime();loadColl(c).then(()=>cb(snapColl(c))).catch(e=>console.error(e));return()=>{}},doc(id){return docRef(c+"/"+id)}}},doc:docRef};
/* ---------- fichiers ---------- */
const SIG={};const pend=new Map();let tmr=null;
function sign(id){if(SIG[id]&&SIG[id].e>Date.now())return Promise.resolve(SIG[id].u);if(pend.has(id))return pend.get(id).p;let res;const p=new Promise(r=>res=r);pend.set(id,{p,res});clearTimeout(tmr);tmr=setTimeout(flush,30);return p}
async function flush(){const ids=[...pend.keys()];const P=new Map(pend);pend.clear();for(let i=0;i<ids.length;i+=100){const part=ids.slice(i,i+100);const{data}=await sb.storage.from("medias").createSignedUrls(part,86400);(data||[]).forEach((r,j)=>{const id=part[j];if(r&&r.signedUrl){SIG[id]={u:r.signedUrl,e:Date.now()+80000e3}}P.get(id).res(SIG[id]?SIG[id].u:"")})}}
const blobId=u=>{const m=/^\/_blob\/([^?#]+)/.exec(String(u||""));return m?m[1]:null};
function fix(el){["src","href","poster"].forEach(a=>{const v=el.getAttribute&&el.getAttribute(a);const id=blobId(v);if(id){el.setAttribute("data-blob-"+a,v);sign(id).then(u=>{if(u&&el.getAttribute(a)===v)el.setAttribute(a,u)})}})}
function scan(root){if(!root.querySelectorAll)return;fix(root);root.querySelectorAll('[src^="/_blob/"],[href^="/_blob/"],[poster^="/_blob/"]').forEach(fix)}
const mo=new MutationObserver(ms=>ms.forEach(m=>{if(m.type==="attributes")fix(m.target);else m.addedNodes.forEach(n=>n.nodeType===1&&scan(n))}));
document.addEventListener("DOMContentLoaded",()=>{scan(document.body);mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["src","href","poster"]})});
const ofetch=window.fetch.bind(window);window.fetch=async(u,o)=>{const id=typeof u==="string"?blobId(u):null;if(id){u=await sign(id)}return ofetch(u,o)};
const rid=()=>Math.random().toString(16).slice(2)+Date.now().toString(16)+Math.random().toString(16).slice(2,10);
const assets={async upload(file){const id=rid();const{error}=await sb.storage.from("medias").upload(id,file,{contentType:file.type||"application/octet-stream",upsert:false});if(error)throw error;return{id,url:"/_blob/"+id}},
 async delete(id){await sb.storage.from("medias").remove([id])}};
const downloads={async save({filename,data}){const a=document.createElement("a");a.href=URL.createObjectURL(data);a.download=filename||"fichier";document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}};
const user={async me(){const{data}=await sb.auth.getUser();return{id:data&&data.user?data.user.id:null}},async profiles(ids){const o={};(ids||[]).forEach(i=>o[i]={name:"QG"});return o}};

/* ---------- rangement des fichiers transférés depuis l'ancien QG ---------- */
async function rangerImports(){try{const{data:ids,error}=await sb.from("import_medias").select("id,total,content_type").eq("part",0).limit(500);if(error||!ids||!ids.length)return;
 const bar=document.createElement("div");bar.style.cssText="position:fixed;left:12px;right:12px;bottom:12px;z-index:998;background:#1b1714;color:#fff;border-radius:12px;padding:10px 14px;font:600 13px Inter,system-ui,sans-serif;text-align:center";document.body.appendChild(bar);
 let n=0;for(const r of ids){bar.textContent=`Rangement des fichiers transférés… ${n}/${ids.length}`;
  const{data:parts}=await sb.from("import_medias").select("part,b64").eq("id",r.id).order("part");if(!parts||parts.length<r.total)continue;
  const bins=parts.map(p=>{const s=atob(p.b64);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u});
  const blob=new Blob(bins,{type:r.content_type||"application/octet-stream"});
  const{error:e2}=await sb.storage.from("medias").upload(r.id,blob,{contentType:r.content_type||undefined,upsert:true});
  if(!e2){await sb.from("import_medias").delete().eq("id",r.id);n++}}
 bar.textContent=`✓ ${n} fichiers rangés`;setTimeout(()=>bar.remove(),4000);if(ids.length===500)setTimeout(rangerImports,1000)}catch(e){console.error(e)}}
ready.then(()=>setTimeout(rangerImports,1500));
window.claude={async use(n){await ready;return n==="db"?db:n==="assets"?assets:n==="downloads"?downloads:n==="user"?user:null}};
})();

/* ===== Notifications ===== */
const sb=window.__sb, ready=window.__ready, SB_URL="https://xeldnphplqwotisfccky.supabase.co";

(function(){
const FN=SB_URL+"/functions/v1/envoyer-notifs";
const b64=s=>{const p="=".repeat((4-s.length%4)%4);const r=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(r,c=>c.charCodeAt(0))};
const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
const installe=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
async function abonner(){
  const reg=await navigator.serviceWorker.register("sw.js");await navigator.serviceWorker.ready;
  const perm=await Notification.requestPermission();if(perm!=="granted")throw new Error("refus");
  const {publicKey}=await (await fetch(FN)).json();
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(publicKey)});
  const {data:{user}}=await sb.auth.getUser();
  const {error}=await sb.from("notif_abonnements").upsert({endpoint:sub.endpoint,abonnement:sub.toJSON(),user_id:user&&user.id});
  if(error)throw error;
  localStorage.setItem("qgNotifOk","1");
}
function bandeau(){
  if(document.getElementById("qg-notif"))return;
  const ok=!("Notification" in window)||!("PushManager" in window)?null:Notification.permission;
  if(ok==="granted"&&localStorage.getItem("qgNotifOk"))return;
  if(localStorage.getItem("qgNotifPlusTard")>Date.now())return;
  const d=document.createElement("div");d.id="qg-notif";
  d.style.cssText="position:fixed;left:12px;right:12px;bottom:14px;z-index:9999;max-width:460px;margin:0 auto;background:#1b1714;color:#fff;border-radius:16px;padding:14px 16px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:14px/1.4 Arial,sans-serif";
  let txt,btn=true;
  if(ios&&!installe){txt="🔔 Pour recevoir les notifications sur iPhone : touche <b>Partager</b> ⬆️ puis <b>Sur l'écran d'accueil</b>, et ouvre le QG depuis l'icône.";btn=false}
  else if(ok===null){txt="🔔 Ce navigateur ne reçoit pas les notifications. Ouvre le QG depuis l'icône sur l'écran d'accueil.";btn=false}
  else if(ok==="denied"){txt="🔔 Les notifications sont bloquées : autorise-les dans les réglages du téléphone pour ce site.";btn=false}
  else txt="🔔 Reçois les notifications du QG sur ce téléphone (bilan du jour, ruptures, fournée, relances, pics Instagram).";
  d.innerHTML=`<div>${txt}</div><div style="display:flex;gap:8px;margin-top:10px">${btn?'<button id="qgn-ok" style="flex:1;background:#fff;color:#1b1714;border:0;border-radius:10px;padding:10px;font-weight:700;font-size:14px">Activer</button>':""}<button id="qgn-no" style="background:none;color:#ccc;border:1px solid #555;border-radius:10px;padding:10px 12px;font-size:14px">Plus tard</button></div>`;
  document.body.appendChild(d);
  d.querySelector("#qgn-no").onclick=()=>{localStorage.setItem("qgNotifPlusTard",Date.now()+3*864e5);d.remove()};
  const o=d.querySelector("#qgn-ok");if(o)o.onclick=async()=>{o.textContent="…";try{await abonner();d.innerHTML="✓ Notifications activées sur ce téléphone.";setTimeout(()=>d.remove(),2500)}catch(e){d.querySelector("div").innerHTML=e.message==="refus"?"Tu as refusé : autorise les notifications dans les réglages du téléphone.":"Oups : "+(e.message||e);o.remove()}};
}
window.qgNotifs=abonner;
ready.then(()=>setTimeout(async()=>{
  try{if("Notification" in window&&Notification.permission==="granted"&&"serviceWorker" in navigator){const r=await navigator.serviceWorker.ready;const s=await r.pushManager.getSubscription();if(s)await sb.from("notif_abonnements").upsert({endpoint:s.endpoint,abonnement:s.toJSON()});else localStorage.removeItem("qgNotifOk")}}catch(_){}
  bandeau();
},2500));
})();

/* ===== Mise à jour automatique ===== */
(function(){
const files=["./"];let base=null;
const sig=async()=>(await Promise.all(files.map(f=>fetch(f,{method:"HEAD",cache:"no-store"}).then(r=>r.headers.get("etag")||r.headers.get("last-modified")||"")))).join("|");
async function check(){try{const s=await sig();if(!s)return;if(base===null){base=s;return}if(s!==base){
  const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||document.querySelector(".pt-modal[style*=flex],.gs-wrap[style*=flex]"))return;
  if("serviceWorker" in navigator){const r=await navigator.serviceWorker.getRegistration();if(r)await r.update().catch(()=>{})}
  const t=document.createElement("div");t.textContent="✨ Nouvelle version du QG…";t.style.cssText="position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:99999;background:#1b1714;color:#fff;padding:10px 16px;border-radius:12px;font:600 14px Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)";document.body.appendChild(t);
  setTimeout(()=>location.reload(),900)}}catch(_){}}
check();setInterval(()=>{if(document.visibilityState==="visible")check()},3*60*1000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")check()});
})();

/* ===== Cloche des notifications ===== */
(function(){
const fmt=d=>{const x=new Date(d);return x.toLocaleDateString("fr-FR",{day:"numeric",month:"short"})+" · "+x.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})};
const esc=t=>String(t||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let liste=[];
async function charger(){const {data}=await sb.from("notifs").select("id,titre,texte,url,cree_le").order("id",{ascending:false}).limit(40);liste=data||[];badge()}
function badge(){const vu=+localStorage.getItem("qgNotifVu")||0;const n=liste.filter(x=>x.id>vu).length;const b=document.getElementById("nt-bdg");if(b){b.hidden=!n;b.textContent=n>9?"9+":n}}
function etat(){
  if(!("Notification" in window)||!("PushManager" in window))return /iphone|ipad/i.test(navigator.userAgent)?"Pour les recevoir sur iPhone : Partager ⬆️ → « Sur l'écran d'accueil », puis ouvre le QG depuis l'icône.":"Ce navigateur ne reçoit pas les notifications.";
  if(Notification.permission==="denied")return "Les notifications sont bloquées : autorise-les dans les réglages du téléphone.";
  if(Notification.permission==="granted"&&localStorage.getItem("qgNotifOk"))return "";
  return "btn";
}
function ouvrir(){
  const vu=+localStorage.getItem("qgNotifVu")||0;
  const e=etat();
  const ov=document.createElement("div");ov.className="nt-ov";
  ov.innerHTML=`<div class="nt-box"><div class="nt-top"><b>Notifications</b><button class="pdel" id="nt-x">✕</button></div>
  ${e==="btn"?`<div class="nt-act">🔔 Les notifications ne sont pas encore activées sur ce téléphone.<button id="nt-on">Activer</button></div>`:e?`<div class="nt-act">${e}</div>`:""}
  ${liste.length?liste.map(n=>`<div class="nt-it${n.id>vu?" new":""}" data-ntu="${esc(n.url||"")}" style="cursor:pointer"><b>${esc(n.titre)}</b>${n.texte?`<span>${esc(n.texte)}</span>`:""}<small>${fmt(n.cree_le)}</small></div>`).join(""):`<div class="nt-it"><span>Aucune notification pour l'instant.</span></div>`}</div>`;
  document.body.appendChild(ov);
  const fermer=()=>ov.remove();
  ov.onclick=ev=>{if(ev.target===ov)fermer()};ov.querySelector("#nt-x").onclick=fermer;
  const on=ov.querySelector("#nt-on");if(on)on.onclick=async()=>{on.textContent="…";try{await window.qgNotifs();on.parentNode.textContent="✓ Notifications activées sur ce téléphone.";const b=document.getElementById("qg-notif");if(b)b.remove()}catch(err){on.parentNode.textContent=err.message==="refus"?"Tu as refusé : autorise les notifications dans les réglages du téléphone.":"Oups : "+(err.message||err)}};
  if(liste.length)localStorage.setItem("qgNotifVu",liste[0].id);badge();
}
document.addEventListener("click",ev=>{if(ev.target.closest&&ev.target.closest("#nt-open")){ev.preventDefault();ouvrir()}});
ready.then(()=>{charger();
  sb.channel("qg-notifs").on("postgres_changes",{event:"INSERT",schema:"public",table:"notifs"},()=>charger()).subscribe();
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")charger()});
});
})();

;document.addEventListener("click",e=>{const it=e.target.closest&&e.target.closest("[data-ntu]");if(!it)return;const u=it.dataset.ntu;const ov=document.querySelector(".nt-ov");if(ov)ov.remove();document.body.style.overflow="";if(u&&u.startsWith("#"))location.hash=u});
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener("message",e=>{const u=e.data&&e.data.qgGo;if(u){const i=u.indexOf("#");if(i>=0)location.hash=u.slice(i)}});

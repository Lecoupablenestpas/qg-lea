/* QG Léa — pont Supabase : remplace les services Claude (db, assets, downloads, user) */
(function(){
const SB_URL="https://xeldnphplqwotisfccky.supabase.co", SB_KEY="sb_publishable_VbF-8W-uE0Dnch_q4g_b0g_Gtcm95f3";
const sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
window.__sb=sb;
let ready,readyRes;ready=new Promise(r=>readyRes=r);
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

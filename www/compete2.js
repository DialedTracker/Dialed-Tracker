/* =====================================================================
   Compete v2 — Rankings, Friends and Challenges.
   The scores, levels, cheers and friend list still live in index.html
   (window.DialedCompete). Search, requests, paginated boards with rank
   movement and head-to-head matchups come from Supabase
   (backend/supabase/migrations/0016_compete_v2.sql) through BE below.
   ===================================================================== */
(()=>{
'use strict';
const C=()=>window.DialedCompete||{};
const A=()=>window.DialedApp||{};
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmtN=n=>{n=Math.round(+n||0);return n>=1e6?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n>=1e5?Math.round(n/1e3)+'K':n.toLocaleString()};
const toast=t=>{try{A().toast(t)}catch(_){}};
const haptic=k=>{try{const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;if(H){if(k==='sel')return H.selectionChanged&&H.selectionChanged();if(k==='ok')return H.notification&&H.notification({type:'SUCCESS'});return H.impact({style:k==='heavy'?'HEAVY':k==='med'?'MEDIUM':'LIGHT'})}}catch(_){}try{A().buzz(k==='heavy'?[14,30,22]:k==='ok'?[12,40,18]:k==='med'?14:8)}catch(_){}};
const store={get(k,d){try{const v=localStorage.getItem('cut_'+k);return v?JSON.parse(v):d}catch(_){return d}},set(k,v){try{localStorage.setItem('cut_'+k,JSON.stringify(v))}catch(_){}}};
const native=()=>!!(window.DIALED_NATIVE_BACKEND&&window.DialedSB);

/* ---------------------------------------------------------------- icons */
const I={
 search:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
 users:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.6c2.3.4 3.7 2.2 4 5.4"/></svg>',
 addu:'<svg viewBox="0 0 24 24"><circle cx="10" cy="8.5" r="3.5"/><path d="M3.5 20c.6-3.6 3.2-5.5 6.5-5.5 1.6 0 3 .4 4.1 1.3M18 13v6M15 16h6"/></svg>',
 qr:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 18.5v2M18 14h2.5"/></svg>',
 scan:'<svg viewBox="0 0 24 24"><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16"/></svg>',
 share:'<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>',
 chev:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
 x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 flame:'<svg viewBox="0 0 24 24"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z"/></svg>',
 swords:'<svg viewBox="0 0 24 24"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5L13 3h3v3l-3.5 3.5M5 14l-2 2 3 3 2-2"/></svg>',
 trophy:'<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/></svg>',
 bolt:'<svg viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
 cal:'<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4M8.5 14.5l2 2 4-4"/></svg>',
 steps:'<svg viewBox="0 0 24 24"><path d="M8 15c-2 0-3-1.6-3-4.5S6 4 8 4s3 3 3 6.5S10 15 8 15zM7 18.5c0 1 .5 1.5 1.5 1.5s1.5-.5 1.5-1.5M16 20c-2 0-3-1.6-3-4.5S14 9 16 9s3 3 3 6.5"/></svg>',
 up:'<svg viewBox="0 0 24 24"><path d="M5 18l6-6 4 4 6-7M15 9h6v6"/></svg>',
 globe:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>',
 react:'<svg viewBox="0 0 24 24"><circle cx="11" cy="12.5" r="7.5"/><path d="M8.3 14.5c.7 1 1.6 1.5 2.7 1.5s2-.5 2.7-1.5M8.8 10.5h.01M13.2 10.5h.01M19.5 3v5M17 5.5h5"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
 crown:'<svg viewBox="0 0 26 18"><path d="M1 4l6 5 6-8 6 8 6-5-2.5 13h-19z" fill="url(#cxGold)"/><circle cx="13" cy="2" r="1.6" fill="#FFF6D6"/></svg>'};
const VERI='<svg class="cx-veri" viewBox="0 0 24 24" aria-label="Verified"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" fill="#3B9BFF"/><path d="M8 12.2l2.7 2.7L16.2 9.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MV_UP='<svg viewBox="0 0 10 10"><path d="M5 1l4 7H1z"/></svg>',MV_DN='<svg viewBox="0 0 10 10"><path d="M5 9L1 2h8z"/></svg>';

/* ---------------------------------------------------------------- rank emblems
   Every level band has its own metal, the same family as the skins. */
const TIERS=[[50,'Legend','legend'],[40,'Beast','beast'],[30,'Elite','elite'],[20,'Athlete','plat'],[15,'DIALED In','gold'],[10,'Grinder','silver'],[5,'Regular','bronze'],[1,'Rookie','steel']];
const METAL={steel:['#F2F4F7','#AEB4BD','#5E646D','#E3E6EA'],bronze:['#FBE3C6','#D9965A','#7A4A22','#F0C08E'],silver:['#FFFFFF','#C9CED6','#7D848E','#EEF1F4'],
 gold:['#FFF5D1','#E8C25E','#8A621A','#F7DC8C'],plat:['#F5FBFF','#C7DDEB','#6E8797','#E9F5FF'],elite:['#E9ECF1','#6E737C','#16181C','#A9AFB8'],
 beast:['#FFD8CA','#E0563A','#5A1508','#FF9C7A'],legend:['#FFFFFF','#B8F3FF','#B49BFF','#FFE3A8']};
const tierOf=l=>(TIERS.find(t=>(+l||1)>=t[0])||TIERS[TIERS.length-1]);
let defsDone=false;
const defs=()=>{if(defsDone)return;defsDone=true;let d='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>';
  for(const k in METAL){const m=METAL[k];d+=`<linearGradient id="cxR_${k}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset=".45" stop-color="${m[1]}"/><stop offset=".55" stop-color="${m[2]}"/><stop offset="1" stop-color="${m[3]}"/></linearGradient>`
   +`<linearGradient id="cxT_${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset=".5" stop-color="${m[3]}"/><stop offset=".56" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[0]}"/></linearGradient>`}
  d+='<radialGradient id="cxFace" cx=".35" cy=".25" r=".95"><stop offset="0" stop-color="#2E3138"/><stop offset=".65" stop-color="#121317"/><stop offset="1" stop-color="#08090B"/></radialGradient>'
   +'<linearGradient id="cxGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D6"/><stop offset=".5" stop-color="#E9C46C"/><stop offset="1" stop-color="#8A621A"/></linearGradient></defs></svg>';
  document.body.insertAdjacentHTML('beforeend',d)};
const emblem=(lvl,cls='')=>{defs();const l=Math.max(1,+lvl||1),k=tierOf(l)[2];
  return`<span class="cx-emb ${cls}" title="Level ${l} · ${esc(tierOf(l)[1])}"><svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 1.5 46 14v24L24 50.5 2 38V14z" fill="url(#cxR_${k})"/><path d="M24 6 42 16.3v19.4L24 46 6 35.7V16.3z" fill="url(#cxFace)"/>`
   +`<path d="M24 6 42 16.3v19.4L24 46 6 35.7V16.3z" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1"/><text x="24" y="${l>=100?33:34.5}" text-anchor="middle" font-size="${l>=100?15:l>=10?19:21}" fill="url(#cxT_${k})">${l}</text></svg></span>`};

/* ---------------------------------------------------------------- people */
const P={};   // id -> {name, username, photo, verified, lvl, skin}
const me=()=>C().myId;
const pname=id=>id===me()?(C().myName&&C().myName())||'You':((P[id]&&P[id].name)||'Member');
const pfp=(id,cls='')=>{const p=P[id]||{};const ph=p.photo;const ok=ph&&(/^https:\/\//.test(ph)||/^blob:/.test(ph)||(id===me()&&/^data:image\//.test(ph)));
  return`<span class="cx-pf ${cls}">${ok?`<img src="${esc(ph)}" alt="" loading="lazy">`:esc((pname(id)[0]||'M').toUpperCase())}</span>`};
const avw=(id,lvl)=>`<span class="cx-avw">${pfp(id)}${lvl?emblem(lvl):''}</span>`;
const skins=()=>{try{return A().skins?A().skins():[]}catch(_){return[]}};
const skinName=id=>{const k=skins().find(s=>s.id===id);return k?k.name:''};
const learn=list=>(list||[]).forEach(x=>{if(!x||!x.id)return;const o=P[x.id]=P[x.id]||{};
  if(x.name!=null)o.name=x.name;if(x.username!==undefined)o.username=x.username;if(x.photo)o.photo=x.photo;if(x.verified!=null)o.verified=x.verified;
  if(x.lvl!=null)o.lvl=x.lvl;if(x.skin!==undefined)o.skin=x.skin;if(x.relation)o.relation=x.relation;if(x.mutuals!=null)o.mutuals=x.mutuals});
const myself=()=>{const id=me();if(!id)return;const ph=C().myPhoto&&C().myPhoto();P[id]={...(P[id]||{}),name:(C().myName&&C().myName())||(P[id]&&P[id].name)||'You',...(ph?{photo:ph}:{}),lvl:C().level?C().level().lvl:1,skin:window.__skinId||''}};

/* ---------------------------------------------------------------- backend */
const supa=()=>{let sb=null;const get=async()=>sb||(sb=await window.DialedSB());
  const rpc=async(f,a)=>{const c=await get();const r=await c.rpc(f,a||{});if(r.error)throw new Error(r.error.message||'Something went wrong');return r.data};
  const url=p=>p&&sb?sb.storage.from('posts').getPublicUrl(p).data.publicUrl:'';
  const card=c=>c&&({id:c.id,name:c.name||'',username:c.username||null,photo:url(c.avatar_path),verified:!!c.verified,lvl:c.lvl||null,skin:c.skin||null,mutuals:+c.mutuals||0,relation:c.relation||'none'});
  return{kind:'live',
    async board(scope,metric,week,off,lim){const d=await rpc('leaderboard',{p_scope:scope,p_metric:metric,p_week:week,p_offset:off,p_limit:lim});
      return{total:+d.total||0,me:d.me,rows:(d.rows||[]).map(r=>({id:r.id,rank:r.rank,prev:r.prev,v:+r.v||0,d:r.d||{},p:{id:r.id,name:r.name||'',username:r.username,photo:url(r.avatar_path),verified:!!r.verified,lvl:(r.d&&+r.d.lvl)||null,skin:r.skin}}))}},
    async search(q,off){const d=await rpc('search_users',{p_q:q,p_offset:off||0,p_limit:20});return{rows:(d.rows||[]).map(card),more:!!d.more}},
    async suggestions(){return((await rpc('friend_suggestions',{p_limit:12}))||[]).map(card)},
    async requests(){const d=await rpc('friend_requests_list');return{incoming:(d.incoming||[]).map(x=>({at:x.at,p:card(x.person)})),outgoing:(d.outgoing||[]).map(x=>({at:x.at,p:card(x.person)})),h2h:+d.h2h||0}},
    async friends(){return((await rpc('my_friends_full'))||[]).map(card)},
    async send(id){return rpc('send_friend_request',{p_to:id})},
    async respond(id,yes){return rpc('respond_friend_request',{p_from:id,p_accept:yes})},
    async cancel(id){return rpc('cancel_friend_request',{p_to:id})},
    async remove(id){return rpc('remove_friend',{p_id:id})},
    async block(id){return rpc('block_user',{p_id:id})},
    async profile(id){const d=await rpc('friend_profile',{p_id:id});if(!d)return null;return{...d,card:card(d.card),mutual:(d.mutual||[]).map(m=>({id:m.id,name:m.name,username:m.username,photo:url(m.avatar_path)}))}},
    async h2h(){return((await rpc('my_h2h'))||[]).map(h=>({...h,person:card(h.person)}))},
    async challenge(id,kind,week){return rpc('h2h_challenge',{p_opponent:id,p_kind:kind,p_week:week})},
    async h2hRespond(id,yes){return rpc('h2h_respond',{p_id:id,p_accept:yes})},
    async h2hCancel(id){return rpc('h2h_cancel',{p_id:id})},
    async privacy(){return(await rpc('my_privacy'))||{}},
    async setPrivacy(d,c){return rpc('set_privacy',{p_discoverable:d,p_compare:c})},
    async setUsername(n){return rpc('set_username',{p_name:n})},
    async usernameFree(n){return rpc('username_free',{p_name:n})}}};
/* claude.ai preview (no Supabase): boards come from the shared players list; social features say they need the app */
const local=()=>({kind:'local',
  async board(scope,metric,week,off,lim){const pl=(C().players||[]).filter(p=>!(C().isBlk&&C().isBlk(p.id)));const fr=new Set(C().friendIds?C().friendIds():[]);
    const val=d=>metric==='steps'?+d.steps||0:metric==='vol'?+d.vol||0:metric==='xp'?+d.xp||0:+d.pts||0;
    let L=pl.filter(p=>(metric==='xp'||p.d.week===week)&&(scope==='world'||p.id===me()||fr.has(p.id)));L.sort((a,b)=>val(b.d)-val(a.d)||(+b.d.pts||0)-(+a.d.pts||0));
    const ids=L.map(p=>p.id);let N={};try{N=await C().names(ids)}catch(_){}
    const rows=L.map((p,i)=>({id:p.id,rank:i+1,prev:null,v:val(p.d),d:p.d,p:{id:p.id,name:(N[p.id]&&N[p.id].name)||'',photo:(N[p.id]&&N[p.id].photo)||'',verified:!!(N[p.id]&&N[p.id].verified),lvl:+p.d.lvl||null}}));
    const mi=rows.findIndex(r=>r.id===me());return{total:rows.length,rows:rows.slice(off,off+lim),me:mi>=0?{rank:mi+1,prev:null,v:rows[mi].v}:null}},
  async friends(){const ids=C().friendIds?C().friendIds():[];let N={};try{N=await C().names(ids)}catch(_){}const pl=C().players||[];
    return ids.map(id=>{const d=(pl.find(p=>p.id===id)||{}).d||{};return{id,name:(N[id]&&N[id].name)||'',photo:(N[id]&&N[id].photo)||'',verified:!!(N[id]&&N[id].verified),lvl:+d.lvl||null,relation:'friend'}})},
  async remove(id){C().setFriends((C().friendIds()||[]).filter(x=>x!==id))},
  async block(){}, async requests(){return{incoming:[],outgoing:[],h2h:0}}, async h2h(){return[]}, async suggestions(){return[]},
  async profile(id){const pl=(C().players||[]).find(p=>p.id===id);let N={};try{N=await C().names([id])}catch(_){}
    return{card:{id,name:(N[id]&&N[id].name)||'',photo:(N[id]&&N[id].photo)||'',lvl:pl&&+pl.d.lvl,relation:(C().friendIds()||[]).includes(id)?'friend':'none',mutuals:0},week:pl&&pl.d,bests:pl&&pl.d.bests,compare:true,events:(pl&&pl.d.events)||[],mutual:[],record:{w:0,l:0}}}});
const pickBE=()=>window.__CX_BE||(native()?supa():local());
let BE=null;
const social=()=>BE&&BE.kind!=='local';

/* ---------------------------------------------------------------- state */
const S={view:store.get('cx2view','rank'),scope:store.get('boardScope','world')==='friends'?'friends':'world',period:store.get('cx2period','week'),metric:store.get('boardMode','pts'),
  rows:[],total:0,me:null,off:0,loading:false,err:false,friends:null,req:{incoming:[],outgoing:[],h2h:0},h2h:null,sugg:null,q:'',priv:null,ready:false};
if(!['pts','steps','vol'].includes(S.metric))S.metric='pts';
const LIM=30;
const metricKey=()=>S.period==='all'?'xp':S.metric;
const unit=()=>({pts:'pts',steps:'steps',vol:'lb',xp:'xp'})[metricKey()];
const weekEnd=()=>{const d=new Date((C().WK||'')+'T00:00');d.setDate(d.getDate()+7);return d};
const leftTxt=()=>{const s=Math.max(0,(weekEnd()-Date.now())/1000);const d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return d?`${d}d ${h}h`:h?`${h}h ${m}m`:`${m}m`};

/* ---------------------------------------------------------------- shell */
let root=null,hdr=null;
const mount=()=>{const sec=document.getElementById('compete');if(!sec||root)return!!root;defs();
  root=document.createElement('div');root.id='cx2';sec.prepend(root);sec.classList.add('cx2');
  hdr=document.createElement('div');hdr.id='cxhd';hdr.innerHTML=`<button class="ib" data-a="search" aria-label="Find friends">${I.search}</button><button class="ib" data-a="requests" aria-label="Friend requests">${I.users}<i hidden></i></button><button class="me" data-a="mine" aria-label="Your competitive profile"></button>`;
  const h=document.querySelector('header');if(h)h.appendChild(hdr);
  root.addEventListener('click',onClick);hdr.addEventListener('click',onClick);
  root.addEventListener('input',e=>{if(e.target.id==='cxFind'){S.q=e.target.value;renderFriendsList()}});
  root.addEventListener('submit',e=>{if(e.target.id==='cxStep'){e.preventDefault();const v=$('#cxStepV',root).value;if(v===''||isNaN(+v)||+v<0)return toast('Enter your steps for today');C().setSteps(v);haptic('ok');toast(`${Math.round(+v).toLocaleString()} steps saved`);setTimeout(()=>{C().sync&&C().sync();loadBoard(true)},600)}});
  return true};
const tabWatch=()=>{const upd=()=>{const b=document.querySelector('nav [data-t][aria-selected=true]');const on=!!b&&b.dataset.t==='compete';document.documentElement.classList.toggle('cx2tab',on);if(on&&!S.seen){S.seen=true;refreshAll()}else if(on)softRefresh()};
  const nav=document.querySelector('nav');if(nav)new MutationObserver(upd).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-selected']});upd()};

/* ---------------------------------------------------------------- render */
const renderAll=()=>{if(!root)return;myself();
  root.innerHTML=`<div id="cxOv"></div><button class="cx-live" data-a="live" id="cxLive"></button>
   <div class="cx-seg" role="tablist" aria-label="Compete">${[['rank','Rankings'],['friends','Friends'],['ch','Challenges']].map(([k,l])=>`<button role="tab" data-v="${k}" aria-selected="${S.view===k}">${l}${k==='friends'?'<i id="cxSegReq" hidden></i>':k==='ch'?'<i id="cxSegCh" hidden></i>':''}</button>`).join('')}<span class="bar"></span></div>
   <div id="cxView"></div>`;
  renderOverview();renderLive();renderSeg();renderView();renderHeader()};
const renderHeader=()=>{if(!hdr)return;myself();const id=me();const b=$('.me',hdr);if(b)b.innerHTML=id?pfp(id)+emblem(C().level().lvl):pfp('x');
  const n=(S.req.incoming||[]).length+(+S.req.h2h||0);const i=$('[data-a=requests] i',hdr);if(i){i.hidden=!n;i.textContent=n>9?'9+':n}
  const sr=$('#cxSegReq',root);if(sr){const k=(S.req.incoming||[]).length;sr.hidden=!k;sr.textContent=k}
  const sc=$('#cxSegCh',root);if(sc){const k=(S.h2h||[]).filter(h=>h.status==='pending'&&!h.mine).length;sc.hidden=!k;sc.textContent=k}};
const renderOverview=()=>{const o=$('#cxOv',root);if(!o)return;const L=C().level?C().level():{lvl:1,cur:0,span:100,toNext:100,title:'Rookie'};const st=C().myStats?C().myStats():{pts:0};
  const m=S.me;const mv=m&&m.prev!=null?m.prev-m.rank:null;const w=Math.max(0,Math.min(100,L.span?L.cur*100/L.span:0));
  o.className='cx-ov';o.innerHTML=`<button class="cx-ovtop" data-a="level" aria-label="Level ${L.lvl}, ${esc(L.title)}">${emblem(L.lvl,'shine')}<div class="cx-lvl"><div class="cx-eye">Level ${L.lvl}</div><h3>${esc(L.title)}</h3><div class="cx-xp"><i data-w="${w.toFixed(1)}"></i></div><p class="cx-xpl">${fmtN(L.cur)} / ${fmtN(L.span)} XP · ${fmtN(L.toNext)} to Level ${L.lvl+1}</p></div>${I.chev}</button>
   <div class="cx-stats"><div><b>${fmtN(st.pts)}</b><small>Weekly points</small></div><div><b>${m&&m.rank?'#'+m.rank:'–'}${mvHTML(mv)}</b><small>${S.scope==='friends'?'Friends':'World'} rank</small></div><div><b>${leftTxt()}</b><small>Left this week</small></div></div>`;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{const i=$('.cx-xp i',o);if(i)i.style.width=i.dataset.w+'%'}))};
const mvHTML=(mv,isNew)=>isNew?'<span class="cx-mv new">NEW</span>':mv==null?'':mv>0?`<span class="cx-mv up">${MV_UP}${mv}</span>`:mv<0?`<span class="cx-mv down">${MV_DN}${-mv}</span>`:'<span class="cx-mv same">–</span>';
const renderLive=()=>{const b=$('#cxLive',root);if(!b)return;const s=window.DLive&&DLive.summary?DLive.summary():{unread:0,preview:''};
  b.innerHTML=`<i class="dot" aria-hidden="true"></i><div><b>DIALED Live</b><span>${esc(s.preview||'Official updates from the DIALED team')}</span></div><em${s.unread?'':' hidden'}>${s.unread>9?'9+':s.unread}</em>${I.chev}`;
  b.setAttribute('aria-label','DIALED Live'+(s.unread?', '+s.unread+' new':''))};
const renderSeg=()=>{const seg=$('.cx-seg',root);if(!seg)return;const i=['rank','friends','ch'].indexOf(S.view);$('.bar',seg).style.transform=`translateX(${i*100}%)`;
  $$('[data-v]',seg).forEach(b=>b.setAttribute('aria-selected',b.dataset.v===S.view))};
const renderView=()=>{const v=$('#cxView',root);if(!v)return;v.className='cx-view';void v.offsetWidth;
  if(S.view==='friends')renderFriends(v);else if(S.view==='ch')renderChallenges(v);else renderRankings(v)};

/* ---------- rankings */
const renderRankings=v=>{const wk=S.period==='week';
  v.innerHTML=`<div class="cx-filters"><div class="cx-pills" role="group" aria-label="Board"><button data-scope="world" aria-pressed="${S.scope==='world'}">${I.globe}World</button><button data-scope="friends" aria-pressed="${S.scope==='friends'}">${I.users}Friends</button></div>
    <div class="cx-pills" role="group" aria-label="Period"><button data-period="week" aria-pressed="${wk}">Week</button><button data-period="all" aria-pressed="${!wk}">All time</button></div></div>
   ${wk?`<div class="cx-metric" role="group" aria-label="Rank by">${[['pts','Points'],['steps','Steps'],['vol','Lifted']].map(([k,l])=>`<button data-metric="${k}" aria-pressed="${S.metric===k}">${l}</button>`).join('')}</div>`:''}
   <div id="cxCrown"></div><div id="cxStepsIn"></div><div id="cxBoard"></div>`;
  renderCrown();renderStepsIn();renderBoard()};
const renderCrown=()=>{const c=$('#cxCrown',root);if(!c)return;if(S.period!=='week'||S.metric!=='pts'){c.innerHTML='';return}
  const pl=C().players||[],PWK=C().PWK;const lw=pl.map(p=>({id:p.id,l:p.d.week===PWK?{week:PWK,pts:p.d.pts}:p.d.lastWeek})).filter(x=>x.l&&x.l.week===PWK&&x.l.pts>0).sort((a,b)=>b.l.pts-a.l.pts)[0];
  c.innerHTML=lw?`<div class="cx-crown"><svg viewBox="0 0 24 24"><path d="M2 7l5 4 5-7 5 7 5-4-2 12H4z"/></svg><span>Last week’s champion: <b>${esc(pname(lw.id))}</b> · ${fmtN(lw.l.pts)} pts</span></div>`:''};
const renderStepsIn=()=>{const s=$('#cxStepsIn',root);if(!s)return;if(S.period!=='week'||S.metric!=='steps'||(C().hk&&C().hk())){s.innerHTML='';return}
  s.innerHTML=`<form class="cx-steps" id="cxStep"><div><b>${fmtN(C().stepsToday())}</b><small>Your steps today · ${fmtN(C().weekSteps())} this week</small></div><input id="cxStepV" type="number" inputmode="numeric" min="0" max="100000" placeholder="Steps" aria-label="Steps today"><button class="cx-btn cx-sm">Save</button></form>`};
const valTxt=r=>{const k=metricKey();return k==='vol'?fmtN(r.v):k==='steps'?fmtN(r.v):fmtN(r.v)};
const subTxt=r=>{const d=r.d||{},k=metricKey();const u=r.p&&r.p.username?'@'+r.p.username+' · ':'';
  return u+(k==='steps'?`${fmtN(Math.round((+d.steps||0)/7))} a day`:k==='vol'?`${+d.sets||0} sets`:k==='xp'?`Level ${+d.lvl||1} · ${esc(tierOf(+d.lvl||1)[1])}`:`${+d.workouts||0} workout${(+d.workouts||0)===1?'':'s'}`)};
const cheerBtn=id=>{if(id===me())return`<span class="cx-ch done" aria-label="Your cheers">${I.flame}<em>${(C().cheersFor&&C().cheersFor(id))||''}</em></span>`;
  const cool=C().cooling&&C().cooling(id);const n=C().cheersFor?C().cheersFor(id):0;
  return`<button class="cx-ch${cool?' done':''}" data-a="cheer" data-id="${esc(id)}" aria-label="Cheer ${esc(pname(id))} on${cool?', sent':''}">${I.flame}${n?`<em>${n}</em>`:''}</button>`};
const rowHTML=r=>{const id=r.id,d=r.d||{},mine=id===me();const mv=r.prev!=null?r.prev-r.rank:null;const isNew=S.period==='week'&&r.prev==null&&BE&&BE.kind==='live'&&S.hasPrev;
  const f=C().flagOf?C().flagOf(mine?C().myCC():d.cc):'';
  return`<div class="cx-row${mine?' me':''}" data-a="profile" data-id="${esc(id)}" data-uid="${esc(id)}"><div class="cx-rk"><b>${r.rank}</b>${mvHTML(mv,isNew)}</div>${avw(id,mine?C().level().lvl:(+d.lvl||(P[id]&&P[id].lvl)))}
    <div class="cx-nm"><b>${f?`<span class="flg">${f}</span>`:''}<span class="t">${esc(mine?'You':pname(id))}</span>${P[id]&&P[id].verified?VERI:''}</b><small>${subTxt(r)}</small></div>
    <div class="cx-val">${valTxt(r)}<small>${unit()}</small></div>${S.period==='week'?cheerBtn(id):''}</div>`};
const podHTML=top=>{const ord=[top[1],top[0],top[2]];const cls=['p2','p1','p3'],mt=['cx-m2','cx-m1','cx-m3'],nn=[2,1,3];
  return`<div class="cx-pod">${ord.map((r,i)=>r?`<div class="cx-pc ${cls[i]} ${mt[i]}${r.id===me()?' me':''}" data-a="profile" data-id="${esc(r.id)}"><div class="cx-ring">${nn[i]===1?'<span class="cx-crwn">'+I.crown+'</span>':''}${pfp(r.id)}<span class="cx-medal">${nn[i]}</span></div><b class="cx-pn">${esc(r.id===me()?'You':pname(r.id))}</b><span class="cx-pv">${valTxt(r)}</span><div class="cx-base"></div></div>`:'<div></div>').join('')}</div>`};
let lastRects=null;
const snapRects=()=>{const b=$('#cxBoard',root);if(!b)return null;const m=new Map();$$('[data-uid]',b).forEach(e=>m.set(e.dataset.uid,e.getBoundingClientRect().top));return m};
const flip=prev=>{if(!prev||RM())return;const b=$('#cxBoard',root);if(!b)return;$$('.cx-list [data-uid]',b).forEach(e=>{const t=prev.get(e.dataset.uid);if(t==null)return;const d=t-e.getBoundingClientRect().top;if(Math.abs(d)<2)return;
  e.style.transition='none';e.style.transform=`translateY(${d}px)`;requestAnimationFrame(()=>{e.style.transition='transform .55s cubic-bezier(.2,.85,.2,1)';e.style.transform=''})})};
const renderBoard=()=>{const b=$('#cxBoard',root);if(!b)return;const prev=lastRects;lastRects=null;
  if(!S.rowsReady){b.innerHTML=Array.from({length:5},()=>'<div class="cx-skel"><i style="width:26px;height:16px"></i><i style="width:40px;height:40px;border-radius:50%"></i><i style="flex:1;height:14px"></i><i style="width:50px;height:18px"></i></div>').join('');return}
  if(S.err&&!S.rows.length){b.innerHTML=`<div class="cx-empty"><b>Can’t reach the board</b><p>${native()?'Check your connection, then try again.':'Leaderboards fill up in the DIALED app. Your points are counting already.'}</p>${native()?'<div class="acts"><button class="cx-btn cx-ghost" data-a="retry">Try again</button></div>':''}</div>`;return}
  const R=S.rows;
  if(!R.length||(S.scope==='friends'&&R.filter(r=>r.id!==me()).length===0)){
    b.innerHTML=S.scope==='friends'?`<div class="cx-empty"><b>Bring your crew</b><p>Add friends to see how you stack up every week. It takes a few taps.</p><div class="acts"><button class="cx-btn" data-a="search">${I.search}Find friends</button><button class="cx-btn cx-ghost" data-a="qr">${I.qr}My code</button></div></div>${R.length?`<div class="cx-list">${R.map(rowHTML).join('')}</div>`:''}`
      :`<div class="cx-empty"><b>No one yet this week</b><p>Points reset every Monday. Finish a workout and you’ll be first on the board.</p></div>`;return}
  const showPod=S.off===0&&R.length>=3&&R[0].rank===1;const top=showPod?R.slice(0,3):[];const rest=showPod?R.slice(3):R;
  const meIn=R.some(r=>r.id===me());const meRow=!meIn&&S.me&&S.me.rank?{id:me(),rank:S.me.rank,prev:S.me.prev,v:S.me.v,d:C().myStats()}:null;
  b.innerHTML=(showPod?podHTML(top):'')+`<div class="cx-list">${(showPod?top.filter(r=>r.id===me()):[]).map(rowHTML).join('')}${rest.map(rowHTML).join('')}</div>`
   +(S.rows.length<S.total?`<button class="cx-more" data-a="more">${S.loading?'Loading…':`Show more · ${fmtN(S.total-S.rows.length)} more`}</button>`:'')
   +(meRow?`<div class="cx-gap" aria-hidden="true"><i></i><i></i><i></i></div><div class="cx-mine">${rowHTML(meRow)}</div>`:'');
  flip(prev)};
const loadBoard=async(quiet)=>{if(!BE)return;if(!quiet){S.rowsReady=false;S.off=0;renderBoard()}if(!quiet)lastRects=null;else lastRects=snapRects();S.loading=true;
  try{const d=await BE.board(S.scope,metricKey(),C().WK,0,Math.max(LIM,quiet?S.rows.length:LIM));S.rows=d.rows;S.total=d.total;S.me=d.me;S.err=false;S.hasPrev=d.rows.some(r=>r.prev!=null);learn(d.rows.map(r=>r.p))}
  catch(e){S.err=true;if(!quiet)S.rows=[]}
  S.loading=false;S.rowsReady=true;if(S.view==='rank')renderBoard();renderOverview()};
const loadMore=async()=>{if(S.loading||S.rows.length>=S.total)return;S.loading=true;renderBoard();
  try{const d=await BE.board(S.scope,metricKey(),C().WK,S.rows.length,LIM);learn(d.rows.map(r=>r.p));const have=new Set(S.rows.map(r=>r.id));S.rows=S.rows.concat(d.rows.filter(r=>!have.has(r.id)));S.total=d.total}catch(_){toast('Couldn’t load more')}
  S.loading=false;renderBoard()};

/* ---------- friends */
const relBtn=p=>{const r=p.relation||'none';
  if(r==='friend')return`<button class="cx-btn cx-sm cx-on" data-a="profile" data-id="${esc(p.id)}">${I.check}Friends</button>`;
  if(r==='requested')return`<button class="cx-btn cx-sm cx-ghost" data-a="cancel" data-id="${esc(p.id)}">Requested</button>`;
  if(r==='incoming')return`<button class="cx-btn cx-sm" data-a="accept" data-id="${esc(p.id)}">Accept</button>`;
  return`<button class="cx-btn cx-sm" data-a="add" data-id="${esc(p.id)}">${I.addu}Add</button>`};
const personLine=p=>{const bits=[];if(p.username)bits.push('@'+esc(p.username));if(p.lvl)bits.push('Level '+p.lvl);if(p.skin&&skinName(p.skin))bits.push(`<span class="cx-skn">${esc(skinName(p.skin))}</span>`);if(p.mutuals)bits.push(`${p.mutuals} mutual${p.mutuals===1?'':'s'}`);return bits.join(' · ')};
const renderFriends=v=>{const inc=S.req.incoming||[];
  v.innerHTML=`${inc.length?`<button class="cx-req" data-a="requests"><span class="avs">${inc.slice(0,3).map(x=>pfp(x.p.id)).join('')}</span><div class="t"><b>${inc.length} friend request${inc.length===1?'':'s'}</b><small>${esc(inc.slice(0,2).map(x=>pname(x.p.id)).join(', '))}${inc.length>2?' and more':''}</small></div>${I.chev}</button>`:''}
   <div class="cx-acts3"><button data-a="search">${I.search}Search</button><button data-a="scan">${I.scan}Scan code</button><button data-a="qr">${I.qr}My code</button></div>
   <div class="cx-find">${I.search}<input id="cxFind" type="search" placeholder="Search your friends" autocomplete="off" enterkeyhint="search" value="${esc(S.q)}" aria-label="Search your friends"></div>
   <div id="cxFl"></div><div id="cxSugg"></div><div id="cxAct"></div>`;
  renderFriendsList();renderSugg();renderActivity()};
const weekOf=id=>{const p=(C().players||[]).find(x=>x.id===id);return p&&p.d&&p.d.week===C().WK?p.d:null};
const lastEvent=id=>{const p=(C().players||[]).find(x=>x.id===id);const e=p&&p.d&&(p.d.events||[])[0];return e&&Date.now()-e.t<36e5*30?e:null};
const renderFriendsList=()=>{const box=$('#cxFl',root);if(!box)return;
  if(S.friends==null){box.innerHTML=Array.from({length:3},()=>'<div class="cx-skel"><i style="width:40px;height:40px;border-radius:50%"></i><i style="flex:1;height:14px"></i></div>').join('');return}
  const q=S.q.trim().toLowerCase();const L=S.friends.filter(p=>!(C().isBlk&&C().isBlk(p.id))).filter(p=>!q||(pname(p.id)+' '+(p.username||'')).toLowerCase().includes(q));
  const pts=id=>+((weekOf(id)||{}).pts)||0;L.sort((a,b)=>pts(b.id)-pts(a.id));
  if(!S.friends.length){box.innerHTML=`<div class="cx-empty"><b>Your crew starts here</b><p>Search by @username, scan a friend’s code or send your invite link. Friends see each other on the weekly board.</p><div class="acts"><button class="cx-btn" data-a="share">${I.share}Invite friends</button></div></div>`;return}
  box.innerHTML=`<div class="cx-sec"><span class="cx-eye">${S.friends.length} friend${S.friends.length===1?'':'s'}</span></div>`+(L.length?`<div class="cx-list">${L.map(p=>{const w=weekOf(p.id),e=lastEvent(p.id);
    return`<div class="cx-row cx-fr" data-a="profile" data-id="${esc(p.id)}">${avw(p.id,p.lvl)}<div class="cx-nm"><b><span class="t">${esc(pname(p.id))}</span>${p.verified?VERI:''}</b><small>${e?`<span class="st"><i></i>${esc(e.x)}</span>`:(p.username?'@'+esc(p.username)+' · ':'')+(w?`${+w.workouts||0} workouts this week`:'Not on the board this week')}</small></div>
     <div class="cx-val">${w?fmtN(w.pts):'–'}<small>pts</small></div>${cheerBtn(p.id)}</div>`}).join('')}</div>`:`<p class="cx-xpl" style="padding:14px 2px">No friends match “${esc(S.q)}”.</p>`)};
const renderSugg=()=>{const box=$('#cxSugg',root);if(!box)return;const L=(S.sugg||[]).filter(p=>p.relation==='none'||p.relation==='requested');
  box.innerHTML=L.length?`<div class="cx-sec"><span class="cx-eye">People you may know</span></div><div class="cx-sugg">${L.map(p=>`<div class="cx-sg" data-a="profile" data-id="${esc(p.id)}">${avw(p.id,p.lvl)}<b>${esc(pname(p.id))}</b><small>${p.mutuals?`${p.mutuals} mutual friend${p.mutuals===1?'':'s'}`:p.username?'@'+esc(p.username):'&nbsp;'}</small>${relBtn(p)}</div>`).join('')}</div>`:''};
const renderActivity=()=>{const box=$('#cxAct',root);if(!box)return;const fr=new Set((S.friends||[]).map(p=>p.id));const id0=me();const F=[];
  (C().players||[]).forEach(p=>{if(!fr.has(p.id)&&p.id!==id0)return;(p.d.events||[]).forEach(e=>F.push({id:p.id,t:e.t,x:e.x}))});
  (C().cheerDocs||[]).forEach(c=>{(c.d.sent||[]).forEach(s=>{if(s.to===id0&&(fr.has(c.id)||true))F.push({id:c.id,t:s.at,x:s.r&&window.DLive&&DLive.RX&&DLive.RX.find(r=>r.id===s.r)?`sent you ${DLive.RX.find(r=>r.id===s.r).n}`:'cheered you on',rx:s.r})})});
  F.sort((a,b)=>b.t-a.t);const L=F.filter(e=>!(C().isBlk&&C().isBlk(e.id))).slice(0,8);
  box.innerHTML=L.length?`<div class="cx-sec"><span class="cx-eye">Recent activity</span></div>${L.map(e=>`<div class="cx-act">${pfp(e.id)}<p><b>${esc(e.id===id0?'You':pname(e.id))}</b> ${esc(e.x)}<time>${rel(e.t)}</time></p></div>`).join('')}`:''};
const rel=t=>{const s=(Date.now()-t)/1000;if(s<60)return'just now';if(s<3600)return Math.round(s/60)+'m ago';if(s<86400)return Math.round(s/3600)+'h ago';return Math.round(s/86400)+'d ago'};
const loadFriends=async()=>{if(!BE)return;try{const L=await BE.friends();learn(L);S.friends=L}catch(_){S.friends=S.friends||[]}
  if(social()){try{S.sugg=await BE.suggestions();learn(S.sugg)}catch(_){}}if(S.view==='friends')renderFriends($('#cxView',root))};
const loadReq=async()=>{if(!social())return;try{S.req=await BE.requests();learn(S.req.incoming.map(x=>x.p).concat(S.req.outgoing.map(x=>x.p)))}catch(_){}renderHeader();if(S.view==='friends'){const v=$('#cxView',root);v&&renderFriends(v)}};

/* ---------- challenges */
const KINDS={points:{n:'Weekly points',d:'Most DIALED points by Sunday night wins.',ic:I.trophy,u:'pts'},
 consistency:{n:'Consistency',d:'Most days hitting your daily goals. Rest days count when you hit your plan.',ic:I.cal,u:'days'},
 steps:{n:'Steps',d:'Most steps this week. Counts up to 15,000 a day, so there’s no prize for overdoing it.',ic:I.steps,u:'steps'},
 improve:{n:'Personal best week',d:'Beat your own last week by the bigger margin. Fair for any fitness level.',ic:I.up,u:'%'}};
const scoreTxt=(h,v)=>h.kind==='improve'?((v>0?'+':'')+(+v||0).toFixed(0)+'%'):fmtN(v);
const h2hHTML=h=>{const pid=h.person.id,lead=+h.me===+h.them?0:(+h.me>+h.them?1:-1);const tot=Math.abs(+h.me)+Math.abs(+h.them);const share=h.kind==='improve'?50+Math.max(-50,Math.min(50,((+h.me)-(+h.them))/2)):tot?(Math.max(0,+h.me)*100/Math.max(1,Math.max(0,+h.me)+Math.max(0,+h.them))):50;
  const k=KINDS[h.kind];const pend=h.status==='pending';
  return`<div class="cx-h2h" data-a="match" data-h="${esc(h.id)}"><div class="cx-vs"><div class="side${lead>0&&!pend?' lead':''}">${pfp(me())}<b>You</b><span class="cx-sc">${pend?'–':scoreTxt(h,h.me)}</span></div><div class="mid"><b>VS</b><small>${h.final?'Final':pend?'Pending':leftTxt()+' left'}</small></div><div class="side${lead<0&&!pend?' lead':''}">${pfp(pid)}<b>${esc(pname(pid))}</b><span class="cx-sc">${pend?'–':scoreTxt(h,h.them)}</span></div></div>
   ${pend?'':`<div class="cx-tug"><i style="width:${share.toFixed(1)}%"></i></div>`}
   <div class="cx-h2hf"><span class="k">${k.ic.replace('<svg','<svg style="width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2.2"')}${esc(k.n)}</span>${pend?(h.mine?`<span class="acts"><button class="cx-btn cx-sm cx-ghost" data-a="h2hcancel" data-h="${esc(h.id)}">Cancel</button></span>`:`<span class="acts"><button class="cx-btn cx-sm cx-ghost" data-a="h2hno" data-h="${esc(h.id)}">Decline</button><button class="cx-btn cx-sm" data-a="h2hyes" data-h="${esc(h.id)}">Accept</button></span>`):`<span>${h.final?(lead>0?'You won':lead<0?esc(pname(pid))+' won':'Tied'):(lead>0?'You’re ahead':lead<0?'You’re behind':'All square')}</span>`}</div></div>`};
const renderChallenges=v=>{const H=S.h2h;
  if(!social()){v.innerHTML=`<div class="cx-empty"><b>Head-to-head</b><p>Weekly matchups with friends run in the DIALED app.</p></div>${howHTML()}`;return}
  if(H==null){v.innerHTML='<div class="cx-skel" style="height:150px"><i style="flex:1;height:130px;border-radius:18px"></i></div>';return}
  const inc=H.filter(h=>h.status==='pending'&&!h.mine),act=H.filter(h=>h.status==='active'&&!h.final),out=H.filter(h=>h.status==='pending'&&h.mine),fin=H.filter(h=>h.status==='active'&&h.final).slice(0,4);
  v.innerHTML=`${inc.length?`<div class="cx-sec"><span class="cx-eye">Challenges for you</span></div>${inc.map(h2hHTML).join('')}`:''}
   ${act.length?`<div class="cx-sec"><span class="cx-eye">This week</span><span class="cx-eye">${leftTxt()} left</span></div>${act.map(h2hHTML).join('')}`:''}
   <button class="cx-start" data-a="newmatch"><span class="ic">${I.swords}</span><div><b>Challenge a friend</b><small>Points, consistency, steps or a personal-best week. Runs until Sunday night.</small></div>${I.chev}</button>
   ${out.length?`<div class="cx-sec"><span class="cx-eye">Waiting on them</span></div>${out.map(h2hHTML).join('')}`:''}
   ${fin.length?`<div class="cx-sec"><span class="cx-eye">Recent results</span></div>${fin.map(h2hHTML).join('')}`:''}
   ${!H.length?'':''}${howHTML()}`};
const howHTML=()=>`<details class="cx-how"><summary>How weekly scoring works${I.chev}</summary><div class="in">${[['New personal record','40'],['PR attempt hit','+25'],['Each daily goal checked','15'],['All daily goals (bonus)','+25'],['Each set completed','2'],['Full workout finished','+50'],['Meal logged (up to 4 a day)','5']].map(r=>`<div class="r"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('')}<p>Points reset every Monday. Rest days count: hitting your plan on a rest day keeps your streak alive. Only points, workouts, streaks and cheers are shared, never your meals, photos or weight.</p></div></details>`;
const loadH2H=async()=>{if(!social())return;try{const L=await BE.h2h();learn(L.map(h=>h.person));S.h2h=L}catch(_){S.h2h=S.h2h||[]}renderHeader();if(S.view==='ch')renderChallenges($('#cxView',root))};

/* ---------------------------------------------------------------- sheets */
let sheetEl=null;
const sheet=(title,body,{full=false,foot='',onClick=null,cls=''}={})=>{closeSheet(true);const scrim=document.createElement('div');scrim.className='cxs-scrim';const s=document.createElement('div');
  s.className='cxs'+(full?' full':'')+(cls?' '+cls:'');s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.setAttribute('aria-label',title);
  s.innerHTML=`<div class="grab" aria-hidden="true"></div><div class="hd"><h3>${esc(title)}</h3><button class="x" data-a="close" aria-label="Close">${I.x}</button></div><div class="bd">${body}</div>${foot?`<div class="foot">${foot}</div>`:''}`;
  document.body.append(scrim,s);requestAnimationFrame(()=>{scrim.classList.add('on');s.classList.add('on')});
  const close=()=>{scrim.classList.remove('on');s.classList.remove('on');setTimeout(()=>{scrim.remove();s.remove()},RM()?0:400);if(sheetEl===s)sheetEl=null};
  s._close=close;scrim.onclick=close;s.addEventListener('click',e=>{if(e.target.closest('[data-a=close]'))return close();if(onClick)onClick(e,s,close);handle(e)});
  let y0=null,dy=0;s.addEventListener('touchstart',e=>{const bd=$('.bd',s);if(e.target.closest('.bd')&&bd.scrollTop>0)return;y0=e.touches[0].clientY;dy=0;s.style.transition='none'},{passive:true});
  s.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);s.style.transform=`translate3d(0,${dy}px,0)`},{passive:true});
  s.addEventListener('touchend',()=>{if(y0==null)return;s.style.transition='';s.style.transform='';if(dy>100)close();y0=null});
  sheetEl=s;return s};
const closeSheet=now=>{if(!sheetEl)return;if(now){const s=sheetEl;s.previousElementSibling&&s.previousElementSibling.classList.contains('cxs-scrim')&&s.previousElementSibling.remove();s.remove();sheetEl=null}else sheetEl._close()};
const personRow=p=>`<div class="pr" data-a="profile" data-id="${esc(p.id)}">${avw(p.id,p.lvl)}<div class="cx-nm"><b>${esc(pname(p.id))}${p.verified?VERI:''}</b><small>${personLine(p)||'&nbsp;'}</small></div><div class="acts">${relBtn(p)}</div></div>`;

/* search */
let sT=0,sSeq=0;
const openSearch=()=>{if(!social())return toast('Friend search works in the DIALED app');
  const s=sheet('Find friends',`<div class="cx-find" style="margin-top:0">${I.search}<input id="cxQ" type="search" placeholder="Search @username or name" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" aria-label="Search people"></div><div id="cxRes"></div>`,{full:true});
  const q=$('#cxQ',s);setTimeout(()=>q.focus(),RM()?0:380);const res=$('#cxRes',s);
  const idle=async()=>{res.innerHTML=`<div class="cx-sec2"><span class="cx-eye">People you may know</span></div><div id="cxIdle">${(S.sugg||[]).length?(S.sugg||[]).map(personRow).join(''):`<div class="empty"><b>Find your people</b><p>Search by @username or name, or scan a friend’s DIALED code.</p><button class="cx-btn cx-ghost" data-a="scan">${I.scan}Scan a code</button></div>`}</div>`};
  idle();
  const run=async(more)=>{const v=q.value.trim();if(v.replace(/^@/,'').length<2){idle();return}const seq=++sSeq;
    if(!more)res.innerHTML=Array.from({length:4},()=>'<div class="cx-skel"><i style="width:40px;height:40px;border-radius:50%"></i><i style="flex:1;height:14px"></i><i style="width:64px;height:30px"></i></div>').join('');
    try{const off=more?$$('.pr',res).length:0;const d=await BE.search(v,off);if(seq!==sSeq)return;learn(d.rows);
      const html=d.rows.map(personRow).join('');
      if(!more)res.innerHTML=d.rows.length?html:`<div class="empty"><b>No one found</b><p>No DIALED member matches “${esc(v)}”. Invite them and they’ll show up here.</p><button class="cx-btn" data-a="share">${I.share}Send invite link</button></div>`;
      else{$('.cx-more',res)&&$('.cx-more',res).remove();res.insertAdjacentHTML('beforeend',html)}
      if(d.more)res.insertAdjacentHTML('beforeend','<button class="cx-more" data-a="smore" style="width:100%;height:44px;font:600 14px var(--txt);color:var(--t2)">Show more</button>')}
    catch(_){if(seq===sSeq)res.innerHTML='<div class="empty"><b>Search is offline</b><p>Check your connection and try again.</p></div>'}};
  q.addEventListener('input',()=>{clearTimeout(sT);sT=setTimeout(()=>run(false),220)});
  s._smore=()=>run(true)};

/* requests */
const openRequests=async()=>{if(!social())return toast('Friend requests work in the DIALED app');
  let tab='in';const s=sheet('Requests','<div class="tabs" role="tablist"><button role="tab" data-rt="in" aria-selected="true">Received</button><button role="tab" data-rt="out" aria-selected="false">Sent</button></div><div id="cxRq"></div>',{full:true});
  const draw=()=>{const L=tab==='in'?S.req.incoming:S.req.outgoing;const box=$('#cxRq',s);if(!box)return;
    box.innerHTML=(tab==='in'&&S.req.h2h?`<button class="cx-req" data-a="gochal" style="margin:10px 0 4px"><span class="avs"></span><div class="t"><b>${S.req.h2h} matchup${S.req.h2h===1?'':'s'} waiting</b><small>Accept or decline in Challenges</small></div>${I.chev}</button>`:'')
     +(L.length?L.map(x=>{const p=x.p;return`<div class="pr" data-a="profile" data-id="${esc(p.id)}">${avw(p.id,p.lvl)}<div class="cx-nm"><b>${esc(pname(p.id))}</b><small>${personLine(p)||rel(new Date(x.at).getTime())}</small></div><div class="acts">${tab==='in'?`<button class="cx-btn cx-sm cx-ghost" data-a="decline" data-id="${esc(p.id)}">Decline</button><button class="cx-btn cx-sm" data-a="accept" data-id="${esc(p.id)}">Accept</button>`:`<button class="cx-btn cx-sm cx-ghost" data-a="cancel" data-id="${esc(p.id)}">Cancel</button>`}</div></div>`}).join('')
      :`<div class="empty"><b>${tab==='in'?'All caught up':'Nothing pending'}</b><p>${tab==='in'?'Friend requests show up here.':'Requests you send show up here until they answer.'}</p></div>`)};
  s.addEventListener('click',e=>{const t=e.target.closest('[data-rt]');if(t){tab=t.dataset.rt;$$('[data-rt]',s).forEach(b=>b.setAttribute('aria-selected',b===t));draw()}});
  s._redraw=draw;draw();await loadReq();draw()};

/* QR + my code + username */
const inviteLink=code=>{const c=C().config();const base=c.appStoreUrl||'https://apps.apple.com/app/id'+(c.appStoreId||'6840281993');return base+(base.includes('?')?'&':'?')+'dial='+encodeURIComponent(code||'')};
const openQR=async()=>{const s=sheet('My DIALED code','<div class="qr" id="cxQr"><div class="code"><div class="cx-skel" style="height:100%"><i style="flex:1;height:100%"></i></div></div></div>',{full:false});
  let code='';try{code=await C().myFriendCode()}catch(_){}
  const draw=()=>{const box=$('#cxQr',s);if(!box)return;const u=P[me()]&&P[me()].username||(S.priv&&S.priv.username)||'';
    if(!code){box.innerHTML='<div class="empty"><b>Your code is on its way</b><p>It shows up once you’re online. Try again in a moment.</p></div>';return}
    const svg=window.DialedQRsvg?DialedQRsvg('DIALED '+code+' '+inviteLink(code),'#0B0C0E','#FFFFFF'):'';
    box.innerHTML=`<div class="code">${svg}<span class="lg">${emblem(C().level().lvl)}</span></div><h4>${esc(pname(me()))}</h4>${u?`<div class="un">@${esc(u)}</div>`:''}<div class="dc">${esc(code)}</div>
     <div class="row"><button class="cx-btn" data-a="share">${I.share}Share invite</button><button class="cx-btn cx-ghost" data-a="scan">${I.scan}Scan a code</button></div>
     ${social()?usernameBox(u):''}<p class="note" style="text-align:center">Friends can scan this, type your code or search for you. Adding you by code makes you friends both ways.</p><div class="lnks" style="margin-top:12px"><button data-a="refer">Referral rewards: give 20%, get a free month</button></div>`};
  s._redraw=draw;draw();if(social()&&!S.priv){try{S.priv=await BE.privacy();if(S.priv.username){P[me()]={...(P[me()]||{}),username:S.priv.username}}draw()}catch(_){}}
  wireUsername(s)};
const usernameBox=u=>`<div class="uname"><b>${u?'Your username':'Claim your @username'}</b><small>${u?'People can search for you with it.':'So friends can find you in a couple of taps.'}</small><form data-uf><div class="at"><span>@</span><input class="f" name="u" value="${esc(u||'')}" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="yourname" aria-label="Username"></div><button class="cx-btn cx-sm">${u?'Save':'Claim'}</button></form><p class="msg" data-um></p></div>`;
let uT=0;
const wireUsername=s=>{s.addEventListener('input',e=>{if(e.target.name!=='u')return;const m=$('[data-um]',s);const v=e.target.value.trim().toLowerCase().replace(/^@/,'');e.target.value=v.replace(/[^a-z0-9_.]/g,'');clearTimeout(uT);
    if(v.length<3){m.className='msg';m.textContent='3 to 20 letters, numbers, _ or .';return}
    uT=setTimeout(async()=>{try{const ok=await BE.usernameFree(v);m.className='msg '+(ok?'ok':'bad');m.textContent=ok?'@'+v+' is available':'@'+v+' is taken'}catch(_){}},350)});
  s.addEventListener('submit',async e=>{if(!e.target.matches('[data-uf]'))return;e.preventDefault();const v=e.target.u.value.trim();const m=$('[data-um]',s);
    try{const u=await BE.setUsername(v);S.priv={...(S.priv||{}),username:u};P[me()]={...(P[me()]||{}),username:u};m.className='msg ok';m.textContent='Saved. Friends can find you as @'+u;haptic('ok');s._redraw&&setTimeout(s._redraw,900)}
    catch(err){m.className='msg bad';m.textContent=err.message||'Couldn’t save that username';haptic('heavy')}})};
const share=async()=>{let code='';try{code=await C().myFriendCode()}catch(_){}const link=inviteLink(code);const txt=`Compete with me on DIALED. Add me with my code ${code}${P[me()]&&P[me()].username?' or find @'+P[me()].username:''}.`;
  try{const Sh=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Share;if(Sh){await Sh.share({title:'Join me on DIALED',text:txt,url:link});return}}catch(_){return}
  try{if(navigator.share){await navigator.share({title:'Join me on DIALED',text:txt,url:link});return}}catch(_){return}
  try{await navigator.clipboard.writeText(txt+' '+link);toast('Invite copied')}catch(_){toast('Your code: '+code)}};
const scan=async()=>{const C=window.Capacitor;const pl=C&&C.isNativePlatform&&C.isNativePlatform()?((C.Plugins&&C.Plugins.DialedScan)||(C.registerPlugin?C.registerPlugin('DialedScan'):null)):null;
  if(!pl){openCodeEntry();return}
  try{const r=await pl.scan();if(r&&r.denied){toast('Allow camera access for DIALED in Settings');return}if(!r||!r.value)return;
    const m=String(r.value).toUpperCase().match(/DIAL[A-Z0-9]{5}/);if(!m){toast('That isn’t a DIALED code');haptic('heavy');return}await addByCode(m[0])}catch(_){openCodeEntry()}};
const openCodeEntry=()=>{const s=sheet('Add by code',`<p class="note" style="margin-top:0">Type the code under your friend’s QR. It starts with DIAL.</p><form data-cf style="margin-top:14px"><div class="at" style="position:relative"><input class="f" name="c" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="DIAL·····" aria-label="Friend code" style="padding-left:12px!important;text-transform:uppercase;letter-spacing:.14em;font-weight:700;text-align:center"></div><p class="msg" data-cm style="margin:8px 2px 0;font:500 13px var(--txt);color:var(--down);min-height:1.2em"></p><button class="cx-btn" style="width:100%;margin-top:6px">Add friend</button></form>`);
  setTimeout(()=>{const i=$('[name=c]',s);i&&i.focus()},350);
  s.addEventListener('submit',async e=>{if(!e.target.matches('[data-cf]'))return;e.preventDefault();const ok=await addByCode(e.target.c.value,$('[data-cm]',s));if(ok)s._close()})};
const addByCode=async(code,msgEl)=>{const r=await C().addFriendCode(code);if(!r.ok){if(msgEl)msgEl.textContent=r.reason;else toast(r.reason);haptic('heavy');return false}
  haptic('ok');let N={};try{N=await C().names([r.id])}catch(_){}toast(`${(N[r.id]&&N[r.id].name)||'Friend'} added`);loadFriends();loadBoard(true);return true};

/* my profile */
const openMine=async()=>{myself();const id=me();const L=C().level();const st=C().myStats();
  const s=sheet('Your profile',`<div class="pfh">${avw(id,L.lvl)}<h4>${esc(pname(id))}</h4><div class="un" id="cxMyU">${P[id]&&P[id].username?'@'+esc(P[id].username):''}</div><div class="chips"><span>Level ${L.lvl} · ${esc(L.title)}</span>${window.__skinId?`<span><i style="--sk1:${skinMetal(window.__skinId)[0]};--sk2:${skinMetal(window.__skinId)[2]}"></i>${esc(skinName(window.__skinId))}</span>`:''}${S.me&&S.me.rank?`<span>#${S.me.rank} this week</span>`:''}</div></div>
   <div class="pfa"><button data-a="qr">${I.qr}My code</button><button data-a="name">${I.users}Edit name</button><button data-a="level">${I.trophy}Level</button></div>
   <div class="cmp"><div class="h"><span>This week</span><span></span><span></span></div>${[['Points',st.pts],['Workouts',st.workouts],['Day streak',st.streak],['Steps',st.steps]].map(r=>`<div class="r"><small style="text-align:left">${r[0]}</small><span></span><b>${fmtN(r[1])}</b></div>`).join('')}</div>
   ${social()?`<div class="cx-sec2"><span class="cx-eye">Privacy</span></div><div id="cxPriv"><div class="tg"><div><b>Show me in search</b><small>Off: people can only add you with your code or QR.</small></div><button class="sw" role="switch" data-a="priv" data-k="d" aria-checked="true" aria-label="Show me in search"></button></div><div class="tg"><div><b>Let friends compare stats</b><small>Off: friends see your board numbers, not your best lifts.</small></div><button class="sw" role="switch" data-a="priv" data-k="c" aria-checked="true" aria-label="Let friends compare stats"></button></div></div>${usernameBox(P[id]&&P[id].username)}`:''}
   <p class="note">Only points, workouts, streaks, steps and lifting totals are shared. Meals, photos and weight stay private.</p>`,{full:true});
  if(social()){wireUsername(s);try{S.priv=await BE.privacy();const set=(k,v)=>{const b=$(`[data-k=${k}]`,s);b&&b.setAttribute('aria-checked',String(v!==false))};set('d',S.priv.discoverable);set('c',S.priv.compare);if(S.priv.username){P[id]={...(P[id]||{}),username:S.priv.username};$('#cxMyU',s).textContent='@'+S.priv.username;const f=$('[name=u]',s);if(f)f.value=S.priv.username}}catch(_){}}};
const skinMetal=id=>{const k=skins().find(s=>s.id===id);return(k&&k.m)||['#FFFFFF','#AAAAAA','#666666']};

/* friend profile */
const openProfile=async id=>{if(id===me())return openMine();const s=sheet(pname(id),'<div class="pfh"><div class="cx-skel" style="height:200px"><i style="flex:1;height:180px"></i></div></div>',{full:true});s.dataset.pid=id;
  let d=null;try{d=await BE.profile(id)}catch(_){}
  if(!d){$('.bd',s).innerHTML='<div class="empty"><b>Profile unavailable</b><p>This person keeps their profile private, or isn’t on DIALED any more.</p></div>';return}
  learn([d.card]);const p=d.card;const rl=p.relation||'none';const w=d.week&&d.week.week===C().WK?d.week:null;const mine=C().myStats();const L=p.lvl||(w&&w.lvl)||1;
  const skn=p.skin&&skinName(p.skin);const skm=skn?skinMetal(p.skin):null;const sk=skins().find(x=>x.id===p.skin);if(sk&&sk.glow)s.style.setProperty('--skg',sk.glow);
  const cmpRows=[['Points','pts'],['Workouts','workouts'],['Day streak','streak'],['Perfect days','perfect'],['Steps','steps'],['Lifted (lb)','vol']];
  $('.hd h3',s).textContent=pname(id);
  $('.bd',s).innerHTML=`<div class="pfh">${avw(id,L)}<h4>${esc(pname(id))}${p.verified?VERI:''}</h4>${p.username?`<div class="un">@${esc(p.username)}</div>`:''}
    <div class="chips"><span>Level ${L} · ${esc(tierOf(L)[1])}</span>${skn?`<span><i style="--sk1:${skm[0]};--sk2:${skm[2]}"></i>${esc(skn)}</span>`:''}${p.mutuals?`<span>${p.mutuals} mutual${p.mutuals===1?'':'s'}</span>`:''}${d.friends_count?`<span>${d.friends_count} friends</span>`:''}</div></div>
   <div class="pfa">${rl==='friend'?`<button class="fl" data-a="cheer" data-id="${esc(id)}"${C().cooling&&C().cooling(id)?' disabled':''}>${I.flame}${C().cooling&&C().cooling(id)?'Cheered':'Cheer'}</button><button data-a="react" data-id="${esc(id)}">${I.react}React</button><button data-a="newmatch" data-id="${esc(id)}">${I.swords}Challenge</button>`
      :rl==='requested'?`<button data-a="cancel" data-id="${esc(id)}">${I.check}Requested</button><button data-a="cheer" data-id="${esc(id)}">${I.flame}Cheer</button><button data-a="share">${I.share}Invite</button>`
      :rl==='incoming'?`<button data-a="accept" data-id="${esc(id)}">${I.check}Accept</button><button data-a="decline" data-id="${esc(id)}">${I.x}Decline</button><button data-a="cheer" data-id="${esc(id)}">${I.flame}Cheer</button>`
      :`<button data-a="add" data-id="${esc(id)}">${I.addu}Add friend</button><button data-a="cheer" data-id="${esc(id)}">${I.flame}Cheer</button><button data-a="share">${I.share}Invite</button>`}</div>
   ${(d.record&&(+d.record.w||+d.record.l))?`<div class="rec"><span>Head-to-head</span><b>${+d.record.w}–${+d.record.l}</b><span>you lead</span></div>`.replace('you lead',+d.record.w>=+d.record.l?(+d.record.w===+d.record.l?'all square':'you lead'):esc(pname(id))+' leads'):''}
   ${w?`<div class="cmp"><div class="h"><span>You</span><span>This week</span><span>${esc(pname(id).split(' ')[0])}</span></div>${cmpRows.map(([l,k])=>{const a=+mine[k]||0,b=+w[k]||0;return`<div class="r"><b class="${a>b?'w':''}">${fmtN(a)}</b><small>${l}</small><b class="${b>a?'w':''}">${fmtN(b)}</b></div>`}).join('')}</div>`:`<p class="note">${esc(pname(id))} isn’t on this week’s board yet.</p>`}
   ${d.bests&&d.bests.length?`<div class="cx-sec2"><span class="cx-eye">Best lifts</span></div><div class="lifts">${d.bests.slice(0,3).map(b=>`<div><b>${fmtN(b.w)}</b><small>${esc(b.n)}</small></div>`).join('')}</div>`:(rl==='friend'&&d.compare===false?'<p class="note">They keep their lifts private.</p>':'')}
   ${(d.events||[]).length?`<div class="cx-sec2"><span class="cx-eye">Recent activity</span></div>${d.events.slice(0,5).map(e=>`<div class="pr" style="cursor:default"><div class="cx-nm"><b style="font-weight:500">${esc(e.x[0].toUpperCase()+e.x.slice(1))}</b><small>${rel(e.t)}</small></div></div>`).join('')}`:''}
   ${(d.mutual||[]).length?`<div class="cx-sec2"><span class="cx-eye">Mutual friends</span></div><div class="mut"><span class="avs">${d.mutual.slice(0,4).map(m=>{learn([m]);return pfp(m.id)}).join('')}</span><span>${esc(d.mutual.slice(0,2).map(m=>m.name||'Friend').join(', '))}${d.mutual.length>2?` and ${d.mutual.length-2} more`:''}</span></div>`:''}
   <div class="lnks">${S.owner?`<button class="red" data-a="rmboard" data-id="${esc(id)}">Remove from board</button>`:''}${rl==='friend'?`<button data-a="unfriend" data-id="${esc(id)}">Remove friend</button>`:''}<button data-a="report" data-id="${esc(id)}">Report</button><button class="red" data-a="block" data-id="${esc(id)}">Block</button></div>`};

/* reactions (exclusive DIALED reactions from Live) */
const openReact=id=>{const RX=(window.DLive&&DLive.RX)||[];if(!RX.length)return cheer(id);const lv=C().level().lvl;
  sheet('Send a reaction',`<div class="rxg">${RX.map(r=>{const lock=lv<r.lvl;return`<button class="${lock?'lock':''}" data-a="rxsend" data-id="${esc(id)}" data-r="${r.id}" aria-label="${esc(r.n)}${lock?', unlocks at Level '+r.lvl:''}">${DLive._rxSvg(r.id)}<span>${esc(r.n)}${lock?`<small>Level ${r.lvl}</small>`:''}</span></button>`}).join('')}</div><p class="note">They’ll see it in their activity. One cheer or reaction per friend each hour.</p>`)};

/* matchups */
const openNewMatch=async preset=>{if(!social())return toast('Matchups run in the DIALED app');if(S.friends==null)await loadFriends();
  const F=(S.friends||[]).filter(p=>!(C().isBlk&&C().isBlk(p.id)));let pick=preset||null,kind='points';
  if(!F.length){sheet('Challenge a friend',`<div class="empty"><b>Add a friend first</b><p>Matchups are between friends. Find your crew, then challenge them.</p><button class="cx-btn" data-a="search">${I.search}Find friends</button></div>`);return}
  const s=sheet('Challenge a friend','<div id="cxNm"></div>',{full:true,foot:`<button class="cx-btn" data-a="sendmatch" disabled>Send challenge</button>`});
  const draw=()=>{$('#cxNm',s).innerHTML=`<div class="cx-sec2" style="margin-top:0"><span class="cx-eye">Opponent</span></div><div class="cx-sugg" style="margin:0 -16px;padding:4px 16px 6px">${F.map(p=>`<button class="cx-sg" data-pick="${esc(p.id)}" style="width:104px;padding:12px 8px;${pick===p.id?'box-shadow:inset 0 0 0 1px rgba(var(--g),.7),0 0 18px -6px rgba(var(--g),.9)':''}">${avw(p.id,p.lvl)}<b>${esc(pname(p.id).split(' ')[0])}</b></button>`).join('')}</div>
     <div class="cx-sec2"><span class="cx-eye">Matchup</span></div><div class="kinds">${Object.entries(KINDS).map(([k,v])=>`<button class="kind" data-kind="${k}" aria-pressed="${kind===k}"><span class="ic">${v.ic}</span><div><b>${v.n}</b><small>${v.d}</small></div></button>`).join('')}</div>
     <p class="note">Runs until Sunday night. Recovery matters: rest days count toward consistency, steps stop counting after 15,000 a day, and nobody wins by overtraining.</p>`;
    $('[data-a=sendmatch]',s).disabled=!pick};
  s.addEventListener('click',e=>{const p=e.target.closest('[data-pick]');if(p){pick=p.dataset.pick;haptic('sel');draw();return}const k=e.target.closest('[data-kind]');if(k){kind=k.dataset.kind;haptic('sel');draw()}});
  s._send=async()=>{const b=$('[data-a=sendmatch]',s);b.disabled=true;b.textContent='Sending…';try{const r=await BE.challenge(pick,kind,C().WK);if(r&&r.ok===false)throw new Error(r.reason);haptic('ok');toast(`Challenge sent to ${pname(pick)}`);s._close();S.view='ch';store.set('cx2view','ch');renderSeg();await loadH2H()}
    catch(e){toast(e.message||'Couldn’t send the challenge');b.disabled=false;b.textContent='Send challenge'}};
  draw()};
const openMatch=h=>{const k=KINDS[h.kind];const pid=h.person.id;
  const s=sheet(k.n,`<div class="mu">${h2hHTML(h).replace('class="cx-h2h"','class="cx-h2h" style="cursor:default"').replace(/data-a="match"/,'')}
    <p class="tl">${h.final?'Final result':h.status==='pending'?(h.mine?'Waiting for '+esc(pname(pid))+' to accept':esc(pname(pid))+' challenged you'):`<b>${leftTxt()}</b> left · ends Sunday night`}</p></div>
   <div class="cx-sec2"><span class="cx-eye">How it works</span></div>
   <div class="rule"><i></i><p><b>${esc(k.n)}.</b> ${esc(k.d)}</p></div>
   ${h.kind==='improve'?`<div class="rule"><i></i><p>Your last week: <b>${fmtN(h.base_me||0)} pts</b>. ${esc(pname(pid))}’s: <b>${fmtN(h.base_them||0)} pts</b>. Gains are capped at +100%.</p></div>`:''}
   <div class="rule"><i></i><p><b>Recovery counts.</b> Rest days on your plan still count as hitting your goals. Push hard, then recover.</p></div>
   <div class="rule"><i></i><p>Scores come from each of your weekly boards and update through the week.</p></div>`,{full:true,foot:h.status==='pending'&&!h.mine?`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="cx-btn cx-ghost" data-a="h2hno" data-h="${esc(h.id)}">Decline</button><button class="cx-btn" data-a="h2hyes" data-h="${esc(h.id)}">Accept</button></div>`:h.status==='active'&&!h.final?`<button class="cx-btn cx-ghost" data-a="cheer" data-id="${esc(pid)}">${I.flame}Cheer ${esc(pname(pid).split(' ')[0])} on</button>`:''})};

/* ---------------------------------------------------------------- actions */
const sparks=el=>{if(RM()||!el)return;const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  for(let i=0;i<7;i++){const s=document.createElement('i');s.className='cx-spark';s.style.left=x+'px';s.style.top=y+'px';document.body.appendChild(s);
    const a=-Math.PI/2+(i-3)*.4,d=16+Math.random()*12;s.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px) scale(.2)`,opacity:0}],{duration:520,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=()=>s.remove()}};
const cheer=async(id,r,btn)=>{if(!C().online)return toast('Connect to the internet to cheer');if(C().cooling&&C().cooling(id))return toast(`You cheered ${pname(id)} recently. Try again in an hour`);
  try{const ok=await C().cheer(id,r);if(ok===false)return toast('You cheered them recently');haptic('med');if(btn){btn.classList.add('done','pop');sparks(btn)}
    toast(r&&window.DLive&&DLive.RX?`${DLive.RX.find(x=>x.id===r).n} sent to ${pname(id)}`:`Cheer sent to ${pname(id)}`);if(sheetEl&&sheetEl.dataset.pid===id){const b=$('.pfa [data-a=cheer]',sheetEl);if(b){b.disabled=true;b.lastChild.textContent='Cheered'}}}
  catch(_){toast('Couldn’t send that cheer')}};
const setRel=(id,rel)=>{if(P[id])P[id].relation=rel;[S.sugg,S.friends].forEach(L=>(L||[]).forEach(p=>{if(p.id===id)p.relation=rel}));
  $$(`.cxs .pr[data-id="${CSS.escape(id)}"] .acts,#cx2 .cx-sg[data-id="${CSS.escape(id)}"] .cx-btn`).forEach(el=>{if(el.classList.contains('acts'))el.innerHTML=relBtn({id,relation:rel});else el.outerHTML=relBtn({id,relation:rel})})};
const addFriend=async(id,btn)=>{if(btn)btn.disabled=true;try{const r=await BE.send(id);if(r&&r.ok===false)throw new Error(r.reason);const st=r&&r.state||'requested';setRel(id,st==='friends'?'friend':'requested');haptic('ok');
    toast(st==='friends'?`You and ${pname(id)} are friends`:`Request sent to ${pname(id)}`);if(btn&&btn.isConnected){btn.classList.add('pop')}if(st==='friends'){loadFriends();loadBoard(true)}loadReq()}
  catch(e){toast(e.message||'Couldn’t send the request');if(btn)btn.disabled=false}};
const respond=async(id,yes)=>{try{await BE.respond(id,yes);haptic(yes?'ok':'sel');setRel(id,yes?'friend':'none');S.req.incoming=S.req.incoming.filter(x=>x.p.id!==id);toast(yes?`You and ${pname(id)} are friends`:'Request declined');
  renderHeader();sheetEl&&sheetEl._redraw&&sheetEl._redraw();if(yes){loadFriends();loadBoard(true)}if(S.view==='friends')renderFriends($('#cxView',root))}catch(_){toast('Couldn’t update that request')}};
const cancelReq=async id=>{try{await BE.cancel(id);setRel(id,'none');S.req.outgoing=S.req.outgoing.filter(x=>x.p.id!==id);haptic('sel');toast('Request cancelled');sheetEl&&sheetEl._redraw&&sheetEl._redraw()}catch(_){toast('Couldn’t cancel')}};
const confirmThen=(btn,label,fn)=>{if(btn.dataset.arm==='1'){fn();return}btn.dataset.arm='1';const old=btn.textContent;btn.textContent=label;haptic('med');setTimeout(()=>{if(btn.isConnected){btn.dataset.arm='';btn.textContent=old}},3500)};
const handle=e=>onClick(e);
const onClick=e=>{const a=e.target.closest('[data-a],[data-v],[data-scope],[data-period],[data-metric]');if(!a)return;
  if(a.dataset.v){if(S.view===a.dataset.v)return;S.view=a.dataset.v;store.set('cx2view',S.view);haptic('sel');renderSeg();renderView();if(S.view==='ch')loadH2H();if(S.view==='friends')loadFriends();return}
  if(a.dataset.scope){if(S.scope===a.dataset.scope)return;S.scope=a.dataset.scope;store.set('boardScope',S.scope);haptic('sel');renderRankings($('#cxView',root));loadBoard();return}
  if(a.dataset.period){if(S.period===a.dataset.period)return;S.period=a.dataset.period;store.set('cx2period',S.period);haptic('sel');renderRankings($('#cxView',root));loadBoard();return}
  if(a.dataset.metric){if(S.metric===a.dataset.metric)return;S.metric=a.dataset.metric;store.set('boardMode',S.metric);haptic('sel');renderRankings($('#cxView',root));loadBoard();return}
  const id=a.dataset.id,act=a.dataset.a;
  switch(act){
   case'close':return;
   case'search':closeSheet(true);return openSearch();case'requests':return openRequests();case'mine':return openMine();case'qr':closeSheet(true);return openQR();
   case'scan':closeSheet(true);return scan();case'share':return share();case'live':return window.DLive&&DLive.open();
   case'level':return C().openLevel();case'name':closeSheet(true);return C().openName();case'retry':return loadBoard();case'more':return loadMore();
   case'profile':if(e.target.closest('button')&&e.target.closest('button')!==a)return;return openProfile(id);
   case'cheer':e.preventDefault&&e.preventDefault();return cheer(id,null,a);
   case'react':return openReact(id);case'rxsend':{const lv=C().level().lvl;const r=(DLive.RX||[]).find(x=>x.id===a.dataset.r);if(r&&lv<r.lvl){toast(`${r.n} unlocks at Level ${r.lvl}`);return}closeSheet();return cheer(id,a.dataset.r)}
   case'add':return addFriend(id,a);case'accept':return respond(id,true);case'decline':return respond(id,false);case'cancel':return cancelReq(id);
   case'unfriend':return confirmThen(a,'Tap again to remove',async()=>{try{await BE.remove(id);C().setFriends((C().friendIds()||[]).filter(x=>x!==id));closeSheet();toast('Removed');loadFriends();loadBoard(true)}catch(_){toast('Couldn’t remove')}});
   case'block':return confirmThen(a,'Tap again to block',async()=>{try{if(social())await BE.block(id)}catch(_){}C().block(id,pname(id));closeSheet();S.friends=(S.friends||[]).filter(p=>p.id!==id);loadBoard(true);renderView()});
   case'report':closeSheet(true);return C().openReport(id,pname(id));
   case'rmboard':return confirmThen(a,'Tap again to remove',async()=>{try{await C().removePlayer(id);closeSheet();toast('Removed from this week’s board');loadBoard(true)}catch(_){toast('Couldn’t remove')}});
   case'refer':closeSheet(true);return C().openRefer();
   case'newmatch':closeSheet(true);return openNewMatch(id);case'sendmatch':return sheetEl&&sheetEl._send&&sheetEl._send();
   case'match':{if(e.target.closest('button'))return;const h=(S.h2h||[]).find(x=>x.id===a.dataset.h);return h&&openMatch(h)}
   case'h2hyes':case'h2hno':return(async()=>{try{const r=await BE.h2hRespond(a.dataset.h,act==='h2hyes');if(r&&r.ok===false)throw new Error(r.reason);haptic(act==='h2hyes'?'ok':'sel');toast(act==='h2hyes'?'Matchup on. Good luck':'Declined');closeSheet();await loadH2H();loadReq()}catch(err){toast(err.message||'Couldn’t update the matchup')}})();
   case'h2hcancel':return(async()=>{try{await BE.h2hCancel(a.dataset.h);toast('Challenge cancelled');await loadH2H()}catch(_){toast('Couldn’t cancel')}})();
   case'gochal':closeSheet();S.view='ch';store.set('cx2view','ch');renderSeg();renderView();return loadH2H();
   case'priv':{const on=a.getAttribute('aria-checked')!=='true';a.setAttribute('aria-checked',String(on));haptic('sel');const sh=a.closest('.cxs');const d=$('[data-k=d]',sh).getAttribute('aria-checked')==='true',c=$('[data-k=c]',sh).getAttribute('aria-checked')==='true';
     BE.setPrivacy(d,c).then(()=>{S.priv={...(S.priv||{}),discoverable:d,compare:c};toast('Saved')}).catch(()=>{a.setAttribute('aria-checked',String(!on));toast('Couldn’t save')});return}
   case'smore':return sheetEl&&sheetEl._smore&&sheetEl._smore();
  }};

/* ---------------------------------------------------------------- data refresh */
const refreshAll=()=>{if(!root)return;BE=BE||pickBE();C().isOwner&&C().isOwner().then(v=>{S.owner=v}).catch(()=>{});renderAll();loadBoard();loadFriends();loadReq();if(S.view==='ch')loadH2H();else setTimeout(loadH2H,800)};
let softT=0,lastSoft=0;
const softRefresh=()=>{clearTimeout(softT);softT=setTimeout(()=>{if(Date.now()-lastSoft<4000)return;lastSoft=Date.now();if(!document.documentElement.classList.contains('cx2tab'))return;
  renderOverview();renderLive();loadBoard(true);if(S.view==='friends'){renderFriendsList();renderActivity()}},400)};
window.addEventListener('dcompete',()=>{if(root&&S.seen)softRefresh()});
window.addEventListener('dlive:entry',()=>{if(root)renderLive()});
setInterval(()=>{if(!root||!document.documentElement.classList.contains('cx2tab')||document.hidden)return;renderOverview();loadReq();if(S.view==='ch')loadH2H()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&root&&document.documentElement.classList.contains('cx2tab'))softRefresh()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetEl)closeSheet()});

/* ---------------------------------------------------------------- start */
const boot=()=>{if(!window.DialedCompete){setTimeout(boot,300);return}if(!mount())return;BE=pickBE();try{window.DLive&&DLive.syncGlow&&DLive.syncGlow()}catch(_){}tabWatch();renderAll()};
if(document.readyState==='complete')setTimeout(boot,200);else window.addEventListener('load',()=>setTimeout(boot,200));
window.DCompete={open:v=>{if(v){S.view=v;renderSeg();renderView()}},refresh:refreshAll,state:S,openProfile,openSearch,openQR,openRequests,openMine,openNewMatch};
})();

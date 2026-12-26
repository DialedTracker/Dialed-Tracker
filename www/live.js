/* =====================================================================
   DIALED Live v2 — official broadcast channel with a thread per broadcast.
   Data lives in Supabase (backend/supabase/migrations/0015_live_v2.sql):
   admins publish, members react / vote / join / reply, all in real time.
   The page talks to a small backend object (BE) so the UI never touches
   tables directly. In the phone app BE is Supabase; with no backend the
   channel shows a connecting state (no simulated activity).
   ===================================================================== */
(()=>{
'use strict';
const D=()=>window.DialedApp||{};
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SHOW_ONLINE=false;
const RM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz=p=>{try{(D().buzz||navigator.vibrate&&navigator.vibrate.bind(navigator))(p)}catch(_){}};
const haptic=k=>{try{const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;if(H){if(k==='sel')return H.selectionChanged&&H.selectionChanged();return H.impact({style:k==='heavy'?'HEAVY':k==='med'?'MEDIUM':'LIGHT'})}}catch(_){}buzz(k==='heavy'?[14,30,22]:k==='med'?14:8)};
const toast=t=>{try{D().toast(t)}catch(_){}};
const store={get(k,d){try{const v=localStorage.getItem('cut_'+k);return v?JSON.parse(v):d}catch(_){return d}},set(k,v){try{localStorage.setItem('cut_'+k,JSON.stringify(v))}catch(_){}}};
const fmtN=n=>{n=+n||0;return n>=1e6?(n/1e6).toFixed(n>=1e7?0:1).replace(/\.0$/,'')+'M':n>=1e4?(n/1e3).toFixed(n>=1e5?0:1).replace(/\.0$/,'')+'K':n.toLocaleString()};
/* the official DIALED mark (the D with the barbell through it), cut in metal and lit by the equipped skin */
const MARK=(dg,bg)=>'<g transform="translate(50 50) skewX(-9) translate(-50 -50)"><path d="M20 16 H48 A34 34 0 0 1 48 84 H20 Z M35 31 H48 A19 19 0 0 1 48 69 H35 Z" fill="url(#'+dg+')" fill-rule="evenodd" mask="url(#lvLogoM)"/><path fill="url(#'+bg+')" d="M27.5 46.75H74.5A1.5 1.5 0 0 1 76 48.25V51.75A1.5 1.5 0 0 1 74.5 53.25H27.5A1.5 1.5 0 0 1 26 51.75V48.25A1.5 1.5 0 0 1 27.5 46.75ZM21.7 37H23.8A2.2 2.2 0 0 1 26 39.2V60.8A2.2 2.2 0 0 1 23.8 63H21.7A2.2 2.2 0 0 1 19.5 60.8V39.2A2.2 2.2 0 0 1 21.7 37ZM78.2 37H80.3A2.2 2.2 0 0 1 82.5 39.2V60.8A2.2 2.2 0 0 1 80.3 63H78.2A2.2 2.2 0 0 1 76 60.8V39.2A2.2 2.2 0 0 1 78.2 37ZM16.9 41.68H17.3A1.6 1.6 0 0 1 18.9 43.28V56.72A1.6 1.6 0 0 1 17.3 58.32H16.9A1.6 1.6 0 0 1 15.3 56.72V43.28A1.6 1.6 0 0 1 16.9 41.68ZM84.7 41.68H85.1A1.6 1.6 0 0 1 86.7 43.28V56.72A1.6 1.6 0 0 1 85.1 58.32H84.7A1.6 1.6 0 0 1 83.1 56.72V43.28A1.6 1.6 0 0 1 84.7 41.68Z"/></g>';
const logo=()=>'<svg viewBox="6 8 90 84" aria-hidden="true">'+MARK('lvLogoD','lvLogoB')+'</svg>';
const myLevel=()=>{try{return D().level?D().level():{lvl:1,title:''}}catch(_){return{lvl:1,title:''}}};

/* ---------------------------------------------------------------- reactions */
const RX=[
 {id:'lockedin',n:'Locked In',lvl:1},{id:'dialed',n:'Dialed',lvl:1},{id:'respect',n:'Respect',lvl:1},{id:'energy',n:'Energy',lvl:1},
 {id:'letsgo',n:'Let’s Go',lvl:1},{id:'champion',n:'Champion',lvl:10,mat:'gold'},{id:'elite',n:'Elite',lvl:20,mat:'ice'}];
const RXI=Object.fromEntries(RX.map(r=>[r.id,r]));
const STD=['👍','🔥','❤️','😂','🙌','💯','💪','👀','🎉','🙏'];
const rxOK=e=>!!RXI[e]||STD.includes(e);
const rxLocked=e=>RXI[e]&&myLevel().lvl<RXI[e].lvl;
const DEFS='<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>'
 +'<linearGradient id="lvRim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".42" stop-color="#B4BAC3"/><stop offset=".56" stop-color="#4A4F58"/><stop offset="1" stop-color="#E2E6EB"/></linearGradient>'
 +'<radialGradient id="lvFace" cx=".36" cy=".26" r=".9"><stop offset="0" stop-color="#3B3F47"/><stop offset=".62" stop-color="#15171B"/><stop offset="1" stop-color="#090A0C"/></radialGradient>'
 +'<linearGradient id="lvGly" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".46" stop-color="#E1E5EA"/><stop offset=".54" stop-color="#9AA1AB"/><stop offset="1" stop-color="#F4F6F8"/></linearGradient>'
 +'<linearGradient id="lvRimG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6D6"/><stop offset=".42" stop-color="#E9C46C"/><stop offset=".56" stop-color="#7E5A1C"/><stop offset="1" stop-color="#F7DC92"/></linearGradient>'
 +'<radialGradient id="lvFaceG" cx=".36" cy=".26" r=".9"><stop offset="0" stop-color="#4A3916"/><stop offset=".62" stop-color="#1E170A"/><stop offset="1" stop-color="#0D0A04"/></radialGradient>'
 +'<linearGradient id="lvGlyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF8E0"/><stop offset=".46" stop-color="#F1D27E"/><stop offset=".54" stop-color="#B0842E"/><stop offset="1" stop-color="#FBE7A8"/></linearGradient>'
 +'<linearGradient id="lvRimI" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6FCFF"/><stop offset=".42" stop-color="#BCD6EA"/><stop offset=".56" stop-color="#3F5869"/><stop offset="1" stop-color="#E6F4FF"/></linearGradient>'
 +'<radialGradient id="lvFaceI" cx=".36" cy=".26" r=".9"><stop offset="0" stop-color="#2C3C4A"/><stop offset=".62" stop-color="#0F161D"/><stop offset="1" stop-color="#06090C"/></radialGradient>'
 +'<linearGradient id="lvGlyI" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".46" stop-color="#D6ECFA"/><stop offset=".54" stop-color="#7FA3BC"/><stop offset="1" stop-color="#F0F9FF"/></linearGradient>'
 +'<linearGradient id="lvLogoD" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".52" stop-color="#E4E7EC"/><stop offset=".58" stop-color="#B9BEC6"/><stop offset="1" style="stop-color:rgb(var(--lvg,255,255,255))"/></linearGradient>'
 +'<linearGradient id="lvLogoB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:rgb(var(--lvg,255,255,255))"/><stop offset=".5" stop-color="#FFFFFF"/><stop offset="1" style="stop-color:rgb(var(--lvg,255,255,255))"/></linearGradient>'
 +'<mask id="lvLogoM" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120"><rect x="-10" y="-10" width="120" height="120" fill="#fff"/><path fill="#000" d="M27.5 44.15H74.5A4.1 4.1 0 0 1 78.6 48.25V51.75A4.1 4.1 0 0 1 74.5 55.85H27.5A4.1 4.1 0 0 1 23.4 51.75V48.25A4.1 4.1 0 0 1 27.5 44.15ZM21.7 34.4H23.8A4.8 4.8 0 0 1 28.6 39.2V60.8A4.8 4.8 0 0 1 23.8 65.6H21.7A4.8 4.8 0 0 1 16.9 60.8V39.2A4.8 4.8 0 0 1 21.7 34.4ZM78.2 34.4H80.3A4.8 4.8 0 0 1 85.1 39.2V60.8A4.8 4.8 0 0 1 80.3 65.6H78.2A4.8 4.8 0 0 1 73.4 60.8V39.2A4.8 4.8 0 0 1 78.2 34.4ZM16.9 39.08H17.3A4.2 4.2 0 0 1 21.5 43.28V56.72A4.2 4.2 0 0 1 17.3 60.92H16.9A4.2 4.2 0 0 1 12.7 56.72V43.28A4.2 4.2 0 0 1 16.9 39.08ZM84.7 39.08H85.1A4.2 4.2 0 0 1 89.3 43.28V56.72A4.2 4.2 0 0 1 85.1 60.92H84.7A4.2 4.2 0 0 1 80.5 56.72V43.28A4.2 4.2 0 0 1 84.7 39.08Z"/></mask>'
 +'<filter id="lvBlur" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>'
 +'</defs></svg>';
const GLY={
 lockedin:g=>`<path d="M12.4 15.2v-2.5a3.6 3.6 0 0 1 7.2 0v2.5" fill="none" stroke="url(#${g})" stroke-width="2.3" stroke-linecap="round"/><rect x="10.4" y="14.6" width="11.2" height="8.6" rx="2.2" fill="url(#${g})"/><circle cx="16" cy="18.2" r="1.25" fill="#15171B"/><path d="M16 18.8v1.8" stroke="#15171B" stroke-width="1.2" stroke-linecap="round"/>`,
 dialed:g=>'<g transform="translate(16 16.4) scale(.2) translate(-50 -50)">'+MARK(g,g).replace(/^<g transform="[^"]+">/,'<g transform="translate(50 50) skewX(-9) translate(-50 -50)">')+'</g>',
 respect:g=>`<g fill="none" stroke="url(#${g})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 13.1l5.4-3.3 5.4 3.3"/><path d="M10.6 17.4l5.4-3.3 5.4 3.3"/><path d="M10.6 21.7l5.4-3.3 5.4 3.3"/></g>`,
 energy:g=>`<path d="M17.9 7.6l-7.4 10h4.7l-1.3 6.8 7.6-10.2h-4.9z" fill="url(#${g})" stroke="rgba(0,0,0,.25)" stroke-width=".4" stroke-linejoin="round"/>`,
 letsgo:g=>`<g fill="none" stroke="url(#${g})" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.4 10.8l5.2 5.2-5.2 5.2"/><path d="M16.2 10.8l5.2 5.2-5.2 5.2"/></g>`,
 champion:g=>`<g fill="url(#${g})"><path d="M11.6 9.4h8.8v3.9a4.4 4.4 0 0 1-8.8 0z"/><path d="M11.4 10.6H9.3c0 2.3 1 3.7 2.8 4.1l.3-1.2c-1-.3-1.5-1.1-1.6-2h.9zM20.6 10.6h2.1c0 2.3-1 3.7-2.8 4.1l-.3-1.2c1-.3 1.5-1.1 1.6-2h-.9z"/><rect x="15" y="17.6" width="2" height="2.6"/><rect x="12.4" y="20.3" width="7.2" height="2.3" rx=".8"/></g>`,
 elite:g=>`<path d="M10 13.4l2.7-3.8h6.6l2.7 3.8L16 22.8z" fill="url(#${g})"/><path d="M10 13.4h12M14.1 9.6l-1.3 3.8L16 22.8l3.2-9.4-1.3-3.8" fill="none" stroke="rgba(10,20,30,.45)" stroke-width=".7" stroke-linejoin="round"/>`};
const rxSvg=id=>{const r=RXI[id];if(!r)return'<span class="uemo">'+esc(id)+'</span>';const m=r.mat==='gold'?'G':r.mat==='ice'?'I':'';
  return'<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.6" fill="url(#lvRim'+m+')"/><circle cx="16" cy="16" r="12.6" fill="url(#lvFace'+m+')"/>'
   +'<circle cx="16" cy="16" r="12.1" fill="none" style="stroke:rgb(var(--lvg,255,255,255))" stroke-opacity=".45" stroke-width=".6"/>'
   +GLY[id]('lvGly'+m)+'<ellipse cx="12.2" cy="9.6" rx="6.4" ry="3.2" fill="#fff" opacity=".08" transform="rotate(-24 12.2 9.6)"/></svg>'};
const rxName=e=>RXI[e]?RXI[e].n:e;

/* ---------------------------------------------------------------- icons */
const IC={
 back:'<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
 bell:'<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>',
 bellOff:'<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 9.4-4.9M18 11v5l1.5 2H8"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0M4 4l16 16"/></svg>',
 info:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.1"/></svg>',
 chev:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
 down:'<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
 plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
 send:'<svg viewBox="0 0 24 24"><path d="M12 19V6M6 11l6-6 6 6"/></svg>',
 smile:'<svg viewBox="0 0 24 24"><circle cx="11" cy="12.5" r="7.5"/><path d="M8.3 14.5c.7 1 1.6 1.5 2.7 1.5s2-.5 2.7-1.5M8.8 10.5h.01M13.2 10.5h.01M19.5 3v5M17 5.5h5"/></svg>',
 dots:'<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>',
 pin:'<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z"/><path d="M12 14v6"/></svg>',
 clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
 image:'<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M20 16l-5-5-8 8"/></svg>',
 mic:'<svg viewBox="0 0 24 24"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
 link:'<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
 poll:'<svg viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
 flag:'<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
 bolt:'<svg viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
 gem:'<svg viewBox="0 0 24 24"><path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/></svg>',
 timer:'<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>',
 quote:'<svg viewBox="0 0 24 24"><path d="M5 18c0-4 1.5-7 5-9M14 18c0-4 1.5-7 5-9"/></svg>',
 star:'<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8-4.3-4.1 5.9-.8z"/></svg>',
 play:'<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
 pause:'<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>',
 stop:'<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
 report:'<svg viewBox="0 0 24 24"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5v.1"/></svg>',
 block:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/></svg>',
 trash:'<svg viewBox="0 0 24 24"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/></svg>',
 eyeOff:'<svg viewBox="0 0 24 24"><path d="M3 12s3.5-6.5 9-6.5c1.8 0 3.3.6 4.6 1.5M21 12s-3.5 6.5-9 6.5c-1.8 0-3.3-.6-4.6-1.5M4 4l16 16"/></svg>',
 heart:'<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></svg>',
 reply:'<svg viewBox="0 0 24 24"><path d="M10 8L5 12.5l5 4.5"/><path d="M5.5 12.5H14a5 5 0 0 1 5 5V19"/></svg>',
 ban:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5M15.5 15.5l5 5M20.5 15.5l-5 5"/></svg>',
 cal:'<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
 users:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 5.2a3.5 3.5 0 0 1 0 6.6M17.5 14.6c2.3.4 3.7 2.2 4 5.4"/></svg>'};
const VERI='<svg class="veri2" viewBox="0 0 24 24" aria-label="Verified DIALED team"><path d="M12 2l2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" style="fill:rgb(var(--lvg,255,255,255))"/><path d="M8 12.2l2.7 2.7L16.2 9.4" fill="none" stroke="#0B0C0E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const HEX='<svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 3 44 14.5v23L24 49 4 37.5v-23z"/></svg>';

const KINDS={
 text:{n:'Update',ic:null},media:{n:'Photo / video',ic:IC.image,eye:null},voice:{n:'Voice',ic:IC.mic,eye:'Voice message'},link:{n:'Link',ic:IC.link,eye:null},
 poll:{n:'Poll',ic:IC.poll,eye:'Poll'},challenge:{n:'Challenge',ic:IC.flag,eye:'Challenge'},feature:{n:'Feature',ic:IC.star,eye:'New feature'},
 skin:{n:'Skin preview',ic:IC.gem,eye:'Skin preview'},countdown:{n:'Countdown',ic:IC.timer,eye:'Countdown'},founder:{n:'Founder note',ic:IC.quote,eye:'From the founders'},
 milestone:{n:'Milestone',ic:IC.bolt,eye:'Community milestone'}};
const METRICS={workouts:'workouts',perfect:'perfect days',meals:'meals logged',streak:'day streak'};

/* ---------------------------------------------------------------- backend: Supabase */
const supa=()=>{
  if(!window.DialedSB||!window.DIALED_NATIVE_BACKEND)return null;
  let sb=null,me=null;const pub=p=>p?sb.storage.from('posts').getPublicUrl(p).data.publicUrl:'';
  const err=e=>{const m=String(e&&(e.message||e.details)||e||'');return new Error(m||'Something went wrong')};
  const ok=r=>{if(r.error)throw err(r.error);return r.data};
  const hydrate=p=>({...p,media:(p.media||[]).map(m=>({...m,url:m.url||pub(m.path)}))});
  return{
    async init(){sb=await window.DialedSB();const{data}=await sb.auth.getUser();me=data&&data.user?data.user.id:null;let info={};try{info=ok(await sb.rpc('live_info'))||{}}catch(_){}return{me,admin:!!info.admin,banned:!!info.banned,info}},
    async info(){return ok(await sb.rpc('live_info'))||{}},
    async ping(){try{return(ok(await sb.rpc('live_ping'))||{}).online}catch(_){return null}},
    async feed(before){let q=sb.from('live_posts').select('*').order('publish_at',{ascending:false}).limit(30);if(before)q=q.lt('publish_at',before);
      const posts=(ok(await q)||[]).map(hydrate);const ids=posts.map(p=>p.id);if(!ids.length)return{posts,counts:[],mine:[],votes:[],recent:[]};
      const[c,m,v,r]=await Promise.all([sb.from('live_counts').select('target_id,k,n').in('target_id',ids),sb.from('live_reactions').select('target_id,emoji').eq('user_id',me).in('target_id',ids),
        sb.from('live_votes').select('post_id,opt').eq('user_id',me).in('post_id',ids),sb.from('live_replies').select('post_id,user_id,created_at').in('post_id',ids).order('created_at',{ascending:false}).limit(300)]);
      return{posts,counts:ok(c)||[],mine:ok(m)||[],votes:ok(v)||[],recent:ok(r)||[]}},
    async post(id){const p=ok(await sb.from('live_posts').select('*').eq('id',id).maybeSingle());return p?hydrate(p):null},
    async counts(ids){return ok(await sb.from('live_counts').select('target_id,k,n').in('target_id',ids))||[]},
    async react(target,kind,emoji,on){if(on)ok(await sb.from('live_reactions').insert({target_id:target,target_kind:kind,emoji}));else ok(await sb.from('live_reactions').delete().eq('target_id',target).eq('user_id',me).eq('emoji',emoji))},
    async vote(post,opt){ok(await sb.from('live_votes').insert({post_id:post,opt}))},
    async leave(post){ok(await sb.from('live_votes').delete().eq('post_id',post).eq('user_id',me))},
    async thread(post){const R=ok(await sb.from('live_replies').select('*').eq('post_id',post).order('created_at',{ascending:true}).limit(400))||[];const ids=R.map(r=>r.id);
      let counts=[],mine=[];if(ids.length){const[c,m]=await Promise.all([sb.from('live_counts').select('target_id,k,n').in('target_id',ids),sb.from('live_reactions').select('target_id,emoji').eq('user_id',me).in('target_id',ids)]);counts=ok(c)||[];mine=ok(m)||[]}
      return{replies:R,counts,mine}},
    async reply(post,body,parent,rank,gif){const row={post_id:post,body:body||null,parent_id:parent||null,rank:Math.max(1,Math.min(999,rank|0||1))};if(gif)row.gif=gif;return ok(await sb.from('live_replies').insert(row).select().single())},
    async delReply(id){ok(await sb.from('live_replies').delete().eq('id',id))},
    async mod(id,action){ok(await sb.rpc('live_mod_reply',{p_id:id,p_action:action}))},
    async ban(user,on){ok(await sb.rpc('live_ban',{p_user:user,p_on:on}))},
    async report(id,reason,kind){const r=await sb.from('live_reports').insert({target_id:id,reason,target_kind:kind||'reply'});if(r.error&&!/duplicate/i.test(r.error.message))throw err(r.error)},
    async publish(p){return hydrate(ok(await sb.from('live_posts').insert(p).select().single()))},
    async update(id,patch){return hydrate(ok(await sb.from('live_posts').update(patch).eq('id',id).select().single()))},
    async remove(id){ok(await sb.from('live_posts').update({deleted_at:new Date().toISOString()}).eq('id',id))},
    async upload(blob,ext){const path=me+'/live-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)+'.'+ext;const r=await sb.storage.from('posts').upload(path,blob,{contentType:blob.type||undefined});if(r.error)throw err(r.error);return{path,url:pub(path)}},
    async profiles(ids){if(!ids.length)return{};let r=await sb.from('public_profiles').select('id,display_name,avatar_path,verified').in('id',ids.slice(0,300));if(r.error)r=await sb.from('public_profiles').select('id,display_name,avatar_path').in('id',ids.slice(0,300));
      return Object.fromEntries((r.data||[]).map(x=>[x.id,{name:x.display_name||'',photo:x.avatar_path?pub(x.avatar_path):'',verified:x.verified===true}]))},
    subscribe(h){const chs=[];const on=(name,table,filter,cb)=>{const o={event:'*',schema:'public',table};if(filter)o.filter=filter;const c=sb.channel(name).on('postgres_changes',o,cb).subscribe();chs.push(c);return c};
      on('lv-posts','live_posts',null,x=>h.post&&h.post(x.new&&x.new.id?x.new:x.old,x.eventType));
      on('lv-counts','live_counts',null,x=>h.count&&h.count(x.new&&x.new.target_id?x.new:x.old,x.eventType));
      return{thread:post=>{const c=on('lv-th-'+post,'live_replies','post_id=eq.'+post,x=>h.reply&&h.reply(x.new&&x.new.id?x.new:x.old,x.eventType));return()=>{try{c.unsubscribe()}catch(_){}}},stop:()=>chs.forEach(c=>{try{c.unsubscribe()}catch(_){}})}}};
};
const pickBE=()=>window.__LIVE_BE||supa();

/* ---------------------------------------------------------------- state */
const S={be:null,me:null,admin:false,banned:false,ready:false,failed:false,posts:new Map(),counts:new Map(),mine:new Map(),votes:new Map(),recent:new Map(),
  profiles:{},online:null,info:{},hasMore:false,thread:null,th:{replies:[],parent:null},open:false,sub:null,unsubTh:null,kind:'text',draft:{},pin:false,schedule:'',media:[]};
const cnt=(t,k)=>(S.counts.get(t)||{})[k]||0;
const setCnt=(t,k,n)=>{const o=S.counts.get(t)||{};o[k]=Math.max(0,n|0);S.counts.set(t,o)};
const mineOf=t=>S.mine.get(t)||new Set();
const sorted=()=>[...S.posts.values()].filter(p=>!p.deleted_at).sort((a,b)=>new Date(a.publish_at)-new Date(b.publish_at));
const isFuture=p=>new Date(p.publish_at).getTime()>Date.now()+5000;
const ensureProfiles=async ids=>{ids=[...new Set(ids)].filter(i=>i&&!S.profiles[i]);if(!ids.length||!S.be)return;ids.forEach(i=>S.profiles[i]={name:'',photo:''});
  try{Object.assign(S.profiles,await S.be.profiles(ids))}catch(_){}
  try{const mp=store.get('myPhoto',''),mn=store.get('lbName','');if(S.me&&ids.includes(S.me))S.profiles[S.me]={...S.profiles[S.me],...(mn?{name:mn}:{}),...(mp?{photo:mp}:{})}}catch(_){}};
const pname=id=>{if(id===S.me)return'You';const n=(S.profiles[id]||{}).name;return n&&!(D().isBad&&D().isBad(n))?n:'Member'};
const pav=(id,cls='')=>{const p=S.profiles[id]||{};const ph=p.photo&&(/^https:\/\//.test(p.photo)||(id===S.me&&/^data:image\//.test(p.photo)));
  return'<span class="lv-ra '+cls+'">'+(ph?'<img src="'+esc(p.photo)+'" alt="" loading="lazy">':esc((pname(id)[0]||'M').toUpperCase()))+'</span>'};
const blocked=()=>store.get('blocked',[])||[];

/* ---------------------------------------------------------------- formatting */
const tm=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
const dayLabel=t=>{const d=new Date(t),n=new Date(),k=x=>x.toDateString();if(k(d)===k(n))return'Today';const y=new Date(n);y.setDate(n.getDate()-1);if(k(d)===k(y))return'Yesterday';
  return d.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})};
const rel=t=>{const s=(Date.now()-new Date(t).getTime())/1000;if(s<45)return'now';if(s<3600)return Math.round(s/60)+'m';if(s<86400)return Math.round(s/3600)+'h';if(s<604800)return Math.round(s/86400)+'d';return new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'})};
const until=t=>{const s=Math.max(0,(new Date(t).getTime()-Date.now())/1000);if(s<3600)return Math.max(1,Math.round(s/60))+'m';if(s<86400)return Math.round(s/3600)+'h';return Math.round(s/86400)+'d'};
const text=x=>{let h=esc(x||'').replace(/(https:\/\/[^\s<]+)/g,u=>'<a href="'+u+'" target="_blank" rel="noopener">'+u.replace(/^https:\/\/(www\.)?/,'').replace(/\/$/,'')+'</a>');return h.replace(/\n/g,'<br>')};
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(_){return''}};
const dur=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};

/* ---------------------------------------------------------------- skin light
   --lvg (an r,g,b triplet on <html>) is the one colour everything in Live is lit with:
   the equipped skin's lighting, the chosen colour mode, or neutral white. In light mode
   it is darkened until it reads on a pale background. */
const syncGlow=()=>{const h=document.documentElement,cs=getComputedStyle(h),light=h.dataset.theme==='light';let g='';
  const sid=window.__skinId||(h.classList.contains('skin')&&h.dataset.skin)||'';
  if(!light)g=cs.getPropertyValue('--ds-glow').trim();
  if(!g&&sid){const k=(D().skins?D().skins():[]).find(x=>x.id===sid);if(k&&k.glow)g=k.glow}
  if(!g&&!h.classList.contains('mono'))g=cs.getPropertyValue('--tA').trim();
  if(!g)g=light?'44,48,56':'255,255,255';
  let c=g.split(',').map(x=>+x);if(c.length!==3||c.some(isNaN))c=light?[44,48,56]:[255,255,255];
  if(light){const L=(.2126*c[0]+.7152*c[1]+.0722*c[2])/255;if(L>.42){const f=.42/L;c=c.map(x=>Math.round(x*f))}}
  const v=c.join(',');if(h.style.getPropertyValue('--lvg')!==v)h.style.setProperty('--lvg',v)};
/* tab switches add a per-tab class (sx2tab, tx2tab…); those can't change the light, so skip the style read */
let glowSig='';const glowKey=()=>{const h=document.documentElement;return h.className.replace(/\b[a-z0-9]+tab\b/g,'').replace(/\s+/g,' ').trim()+'|'+(h.dataset.skin||'')+'|'+(h.dataset.theme||'')+'|'+(window.__skinId||'')};
new MutationObserver(()=>{const k=glowKey();if(k===glowSig)return;glowSig=k;syncGlow()}).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-skin','data-theme']});

/* ---------------------------------------------------------------- shell */
let root=null;
const BGLINES='<div class="lv-bg" aria-hidden="true"><svg viewBox="0 0 400 520" preserveAspectRatio="none"><path class="a" d="M-20 120C80 60 180 210 290 140S420 40 440 70"/><path class="b" d="M-20 120C80 60 180 210 290 140S420 40 440 70"/><path class="c" d="M-20 210C90 170 160 300 280 240S400 150 440 190"/><path class="b" style="opacity:calc(var(--lvA)*.45)" d="M-20 300C100 270 190 360 300 320S410 270 440 290"/></svg><i class="lv-sweep"></i></div>';
const build=()=>{if(root)return root;document.body.insertAdjacentHTML('beforeend',DEFS);
  root=document.createElement('div');root.id='lv';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','DIALED Live');
  root.innerHTML=BGLINES
   +'<div class="lv-hd"><button class="lv-ib" data-a="close" aria-label="Close DIALED Live">'+IC.back+'</button>'
   +'<div class="lv-id"><span class="lv-logo" aria-hidden="true">'+logo()+'</span><div class="lv-ttl"><h2>DIALED <span class="lv-live"><i class="lv-dot"></i>LIVE</span></h2><p class="lv-sub" id="lvSub">&nbsp;</p></div></div>'
   +'<button class="lv-ib" data-a="notif" aria-label="Notification settings" id="lvBell">'+IC.bell+'</button><button class="lv-ib" data-a="info" aria-label="Channel info">'+IC.info+'</button></div>'
   +'<button class="lv-pin" id="lvPin" data-a="topin" hidden><i></i><div><small>Pinned</small><span></span></div>'+IC.chev+'</button>'
   +'<div class="lv-list" id="lvList" role="feed" aria-live="polite" aria-busy="true"></div>'
   +'<button class="lv-newp" id="lvNew" data-a="tonew" hidden>'+IC.down+'<span>New update</span></button>'
   +'<footer class="lv-comp" id="lvComp" hidden></footer>'
   +'<section class="lv-th" id="lvTh" hidden aria-label="Thread"></section>';
  document.body.appendChild(root);wire();return root};

/* ---------------------------------------------------------------- header */
const renderHead=()=>{if(!root)return;const s=$('#lvSub',root);if(!s)return;const on=S.online,mem=S.info&&S.info.members;
  if(!S.be){s.textContent='Official channel';return}
  /* the online count is collected but not shown while DIALED is new (SHOW_ONLINE) */
  s.innerHTML=(SHOW_ONLINE&&on!=null?'<i class="on"></i><b>'+fmtN(on)+'</b> online':'Official channel')+(mem?' · <b>'+fmtN(mem)+'</b> members':'');
  const b=$('#lvBell',root);if(b){const m=store.get('liveMode','all');b.innerHTML=m==='off'?IC.bellOff:IC.bell}};

/* ---------------------------------------------------------------- posts */
const eyebrow=p=>{const k=KINDS[p.kind]||{};let h='';
  if(isFuture(p))h+='<div class="lv-eye"><span class="sched">'+IC.clock+'</span><span class="sched">Scheduled · '+esc(new Date(p.publish_at).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'}))+'</span></div>';
  else if(p.pinned)h+='<div class="lv-eye">'+IC.pin+'Pinned'+(k.eye?' · '+esc(k.eye):'')+'</div>';
  else if(k.eye)h+='<div class="lv-eye">'+(k.ic||'')+esc(k.eye)+'</div>';return h};
const mediaHTML=M=>{M=(M||[]).filter(m=>m&&m.url&&m.type!=='audio');if(!M.length)return'';
  return'<div class="lv-media n'+Math.min(M.length,4)+'">'+M.slice(0,4).map(m=>m.type==='video'?'<video src="'+esc(m.url)+'" playsinline controls preload="metadata"'+(m.poster?' poster="'+esc(m.poster)+'"':'')+'></video>':'<img src="'+esc(m.url)+'" alt="'+esc(m.alt||'')+'" loading="lazy"'+(m.w?' width="'+(+m.w)+'" height="'+(+m.h)+'"':'')+'>').join('')+'</div>'};
const waveHTML=(peaks,n=40)=>{const P=(peaks&&peaks.length?peaks:Array.from({length:n},(_,i)=>.3+.25*Math.sin(i*.7)+.15*Math.sin(i*1.9)));const out=[];
  for(let i=0;i<n;i++){const v=P[Math.floor(i*P.length/n)]||.2;out.push('<i style="height:'+Math.round(16+84*Math.min(1,Math.max(.08,v)))+'%"></i>')}return out.join('')};
const voiceHTML=p=>{const a=(p.media||[]).find(m=>m.type==='audio');if(!a)return'';return'<div class="lv-voice" data-voice="'+esc(a.url)+'"><button class="lv-play" data-a="play" aria-label="Play voice message">'+IC.play+'</button><div class="lv-wave">'+waveHTML(a.peaks)+'</div><time>'+dur(a.dur)+'</time></div>'};
const pollHTML=p=>{const O=(p.meta&&p.meta.options)||[];const mine=S.votes.get(p.id);const tot=cnt(p.id,'votes');const closed=p.meta.closes&&new Date(p.meta.closes)<new Date();
  const show=mine!=null||closed||S.admin;let top=-1,tv=-1;O.forEach((_,i)=>{const v=cnt(p.id,'vote:'+i);if(v>tv){tv=v;top=i}});
  return'<div class="lv-poll" role="group" aria-label="Poll options">'+O.map((o,i)=>{const v=cnt(p.id,'vote:'+i),pc=tot?Math.round(v*100/tot):0;
    return'<button class="lv-opt'+(mine===i?' mine':'')+(show&&i===top&&tv>0?' top':'')+'" data-a="vote" data-o="'+i+'"'+(mine!=null||closed?' aria-disabled="true"':'')+' aria-label="'+esc(o)+(show?', '+pc+' percent':'')+'"><i class="bar" style="width:'+(show?pc:0)+'%"></i><span>'+esc(o)+'</span>'+(show?'<b>'+pc+'%</b>':'')+'</button>'}).join('')+'</div>'
   +'<p class="lv-meta">'+fmtN(tot)+' vote'+(tot===1?'':'s')+(closed?' · Final results':p.meta.closes?' · Closes in '+until(p.meta.closes):'')+(mine==null&&!closed?' · Tap to vote':'')+'</p>'};
const progress=(m,since,ends)=>{try{return D().liveProgress?D().liveProgress(m,since,ends):0}catch(_){return 0}};
const challengeHTML=p=>{const M=p.meta||{},joined=S.votes.has(p.id),n=cnt(p.id,'join'),tgt=Math.max(1,+M.target||1),ended=M.ends&&new Date(M.ends)<new Date();
  const have=joined?Math.min(tgt,progress(M.metric,p.publish_at,M.ends)):0,pct=have/tgt,C=2*Math.PI*26;
  return'<div class="lv-ch"><div class="row"><div class="lv-ring"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="26"/><circle class="pr" cx="32" cy="32" r="26" stroke-dasharray="'+C.toFixed(1)+'" stroke-dashoffset="'+(C*(1-pct)).toFixed(1)+'"/></svg><b>'+(joined?have:tgt)+'</b></div>'
   +'<div><h4>'+esc(M.goal||((tgt)+' '+(METRICS[M.metric]||'workouts')))+'</h4><p>'+(joined?have+' of '+tgt+' '+(METRICS[M.metric]||'')+' done':tgt+' '+(METRICS[M.metric]||'workouts'))+(M.ends?' · '+(ended?'Ended':'Ends in '+until(M.ends)):'')+'</p></div></div>'
   +'<div class="acts">'+(ended?'<span class="lv-meta" style="margin:0">'+fmtN(n)+' took part</span>':joined?'<button class="lv-btn done" data-a="leave">'+IC.check+'Joined</button><span class="lv-meta" style="margin:0">'+fmtN(n)+' in</span>':'<button class="lv-btn" data-a="join">Join challenge</button><span class="lv-meta" style="margin:0">'+fmtN(n)+' joined</span>')+'</div></div>'};
const skinHTML=p=>{const M=p.meta||{};const k=(D().skins?D().skins():[]).find(s=>s.id===M.skin)||{};const m=k.m||['#E6E9ED','#A9AFB8','#6E737C','#3A3E45','#1C1E22'];
  const g=k.glow||'230,235,242';const id='lvsk'+p.id.slice(0,6);
  const mk='<svg class="lv-skm" viewBox="6 8 90 84" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="'+m[0]+'"/><stop offset=".35" stop-color="'+m[1]+'"/><stop offset=".55" stop-color="'+m[3]+'"/><stop offset=".8" stop-color="'+m[2]+'"/><stop offset="1" stop-color="'+m[0]+'"/></linearGradient></defs>'
   +MARK(id,id)+'</svg>';
  return'<div class="lv-skin" style="--sk2:'+esc(m[3])+';--sk3:'+esc(m[4]||'#0c0d10')+';--skg:'+esc(g)+'">'+mk+'<div class="lv-skn"><strong>'+esc(M.name||k.name||'New skin')+'</strong><em>'+esc(M.when||(k.lvl?'Unlocks at Level '+k.lvl:'Coming soon'))+'</em></div></div>'};
const cdParts=t=>{let s=Math.max(0,Math.floor((new Date(t).getTime()-Date.now())/1000));const d=Math.floor(s/86400);s-=d*86400;const h=Math.floor(s/3600);s-=h*3600;const m=Math.floor(s/60);return[d,h,m,s-m*60]};
const cdHTML=p=>{const at=p.meta&&p.meta.at;if(!at)return'';if(new Date(at)<=new Date())return'<div class="lv-cd live" data-cd="'+esc(at)+'"><div><b>Live now</b><small>'+esc(new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+'</small></div></div>';
  const P=cdParts(at);return'<div class="lv-cd" data-cd="'+esc(at)+'" role="timer" aria-label="Countdown">'+['Days','Hours','Min','Sec'].map((l,i)=>'<div><b>'+String(P[i]).padStart(2,'0')+'</b><small>'+l+'</small></div>').join('')+'</div>'};
const msHTML=p=>{const M=p.meta||{};return'<div class="lv-ms"><b data-count="'+(+String(M.value||'').replace(/[^\d.]/g,'')||0)+'">'+esc(M.value||'')+'</b>'+(M.label?'<span>'+esc(M.label)+'</span>':'')+'</div>'};
const bodyHTML=p=>{const M=p.meta||{};let h='';const tt=p.title?'<h3 class="lv-tt">'+esc(p.title)+'</h3>':'';
  switch(p.kind){
   case'founder':h+=(p.body?'<p class="lv-q">'+text(p.body)+'</p>':'')+mediaHTML(p.media)+'<p class="lv-sig"><i></i><span><b>'+esc(M.from||'The founders')+'</b>'+(M.role?' · '+esc(M.role):' · Founder')+'</span></p>';break;
   case'poll':h+=(p.body?'<p class="lv-x" style="font-weight:600;color:var(--t1)">'+text(p.body)+'</p>':'')+pollHTML(p);break;
   case'challenge':h+=tt+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+challengeHTML(p);break;
   case'feature':h+='<div class="lv-feat">'+tt+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+mediaHTML(p.media)+(M.tab?'<button class="lv-btn ghost" data-a="tab" data-tab="'+esc(M.tab)+'">'+esc(M.cta||'Try it now')+IC.chev.replace('<svg','<svg style="width:15px;height:15px"')+'</button>':'')+'</div>';break;
   case'skin':h+=tt+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+skinHTML(p);break;
   case'countdown':h+=tt+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+cdHTML(p);break;
   case'milestone':h+=msHTML(p)+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'');break;
   case'voice':h+=(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+voiceHTML(p);break;
   case'link':h+=tt+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+(M.url?'<a class="lv-link" href="'+esc(M.url)+'" target="_blank" rel="noopener"><span class="fav">'+IC.link+'</span><div><b>'+esc(M.label||host(M.url))+'</b><small>'+esc(host(M.url))+'</small></div>'+IC.chev.replace('<svg','<svg style="width:16px;height:16px;fill:none;stroke:var(--t3);stroke-width:2"')+'</a>':'');break;
   default:h+=tt+(p.body?'<p class="lv-x">'+text(p.body)+'</p>':'')+mediaHTML(p.media)}
  if(M.gif&&M.gif.u&&/^https:\/\/media\d?\.giphy\.com\//.test(M.gif.u))h+='<img class="lv-gif" src="'+esc(M.gif.u)+'" alt="GIF" loading="lazy">';
  return h};
const pillsHTML=(t,kind,max=6)=>{const c=S.counts.get(t)||{},mine=mineOf(t);
  const L=Object.keys(c).filter(k=>k.startsWith('rx:')&&c[k]>0).map(k=>k.slice(3)).filter(rxOK).sort((a,b)=>c['rx:'+b]-c['rx:'+a]||(RXI[a]?-1:1));
  return L.slice(0,max).map(e=>{const n=c['rx:'+e],on=mine.has(e);return'<button class="rx2'+(on?' on':'')+'" data-a="rx" data-t="'+t+'" data-k="'+kind+'" data-e="'+esc(e)+'" aria-pressed="'+on+'" aria-label="'+esc(rxName(e))+', '+n+(on?', you reacted':'')+'"><span class="ic">'+(RXI[e]?rxSvg(e):esc(e))+'</span><b><span>'+fmtN(n)+'</span></b></button>'}).join('')
   +'<button class="rxadd2" data-a="rxpick" data-t="'+t+'" data-k="'+kind+'" aria-label="Add a reaction">'+IC.smile+'</button>'};
const threadBtn=p=>{const n=cnt(p.id,'reply');if(p.meta&&p.meta.replies==='off'&&!n)return'';const R=(S.recent.get(p.id)||[]).slice(0,3);
  return'<button class="lv-thr" data-a="thread" aria-label="'+(n?n+' replies, open thread':'Open thread')+'">'+(R.length?'<span class="avs">'+R.map(u=>{const pr=S.profiles[u]||{};return'<i>'+(pr.photo&&/^https:/.test(pr.photo)?'<img src="'+esc(pr.photo)+'" alt="">':esc((pname(u)[0]||'M').toUpperCase()))+'</i>'}).join('')+'</span>':'')
   +(n?'<span>'+fmtN(n)+' repl'+(n===1?'y':'ies')+'</span>':'<span class="zero">Discuss</span>')+IC.chev+'</button>'};
const authorHTML=p=>{const M=p.meta||{};const name=p.kind==='founder'&&M.from?M.from:'DIALED';const tag=p.kind==='founder'?'Founder':'Team';
  return'<div class="lv-ph"><span class="lv-av" aria-hidden="true">'+logo()+'</span><span class="lv-who"><b>'+esc(name)+'</b>'+VERI+'</span><span class="lv-team">'+tag+'</span><time datetime="'+esc(p.publish_at)+'">'+tm(p.publish_at)+'</time>'
   +(S.admin?'<button class="lv-dots" data-a="pmore" aria-label="Manage this update">'+IC.dots+'</button>':'')+'</div>'};
const postHTML=p=>authorHTML(p)+eyebrow(p)+bodyHTML(p)+'<div class="lv-ft">'+pillsHTML(p.id,'post')+threadBtn(p)+'</div>';
const postEl=p=>{const a=document.createElement('article');a.className='lv-p k-'+p.kind+(p.pinned?' pin':'');a.dataset.id=p.id;a.innerHTML=postHTML(p);a.dataset.sig=sig(p);return a};
const sig=p=>JSON.stringify([p.title,p.body,p.meta,p.media&&p.media.length,p.pinned,p.publish_at,S.counts.get(p.id),[...mineOf(p.id)],S.votes.get(p.id),(S.recent.get(p.id)||[]).slice(0,3),S.admin,cnt(p.id,'reply')]);

/* render the list without layout jumps: keyed nodes, in-place updates, scroll anchoring */
let listEl=null;
const nearBottom=()=>listEl&&listEl.scrollHeight-listEl.scrollTop-listEl.clientHeight<140;
const renderList=(opts={})=>{if(!root||!S.open)return;listEl=$('#lvList',root);listEl.setAttribute('aria-busy',S.ready?'false':'true');
  if(!S.be&&!S.ready){listEl.innerHTML=emptyHTML('offline');return}
  if(!S.ready){if(!listEl.querySelector('.lv-skel'))listEl.innerHTML='<div class="lv-skel"><i></i><i></i><i style="width:70%"></i></div><div class="lv-skel"><i></i><i></i><i style="width:55%"></i></div>';return}
  const L=sorted();if(!L.length){listEl.innerHTML=emptyHTML(S.failed?'failed':'empty');renderPin();return}
  const stick=opts.bottom||nearBottom();const anchor=!stick?firstVisible():null;
  if(listEl.querySelector('.lv-empty,.lv-skel'))listEl.innerHTML='';
  const want=[];let day='';if(S.hasMore)want.push({key:'more'});
  L.forEach(p=>{const d=dayLabel(p.publish_at);if(d!==day){day=d;want.push({key:'d:'+d,day:d})}want.push({key:p.id,p})});
  const have=new Map($$(':scope>[data-key]',listEl).map(e=>[e.dataset.key,e]));
  let prev=null;want.forEach(w=>{let el=have.get(w.key);have.delete(w.key);
    if(!el){if(w.key==='more'){el=document.createElement('button');el.className='lv-more';el.dataset.a='more';el.textContent='Load earlier updates'}
      else if(w.day){el=document.createElement('div');el.className='lv-day';el.textContent=w.day}
      else el=postEl(w.p);el.dataset.key=w.key;if(opts.quiet||!S.animIn)el.style.animation='none'}
    else if(w.p){const s=sig(w.p);if(el.dataset.sig!==s){patchPost(el,w.p);el.dataset.sig=s}}
    const next=prev?prev.nextSibling:listEl.firstChild;if(el!==next)listEl.insertBefore(el,next);prev=el});
  have.forEach(e=>e.remove());
  if(stick)listEl.scrollTop=listEl.scrollHeight;else if(anchor)restore(anchor);
  renderPin();tickers()};
const patchPost=(el,p)=>{el.className='lv-p k-'+p.kind+(p.pinned?' pin':'');
  /* keep media/video elements alive: only swap the parts that changed */
  const tmp=document.createElement('div');tmp.innerHTML=postHTML(p);
  const keepSel='.lv-media,.lv-voice';const oldKeep=$$(keepSel,el),newKeep=$$(keepSel,tmp);
  if(oldKeep.length===newKeep.length&&oldKeep.every((o,i)=>o.outerHTML.replace(/ (style|class)="[^"]*"/g,'')===newKeep[i].outerHTML.replace(/ (style|class)="[^"]*"/g,'')))newKeep.forEach((n,i)=>n.replaceWith(oldKeep[i]));
  /* poll bars animate from their old width */
  const oldBars=$$('.lv-opt .bar',el).map(b=>b.style.width);
  el.replaceChildren(...tmp.childNodes);
  const bars=$$('.lv-opt .bar',el);if(oldBars.length===bars.length)bars.forEach((b,i)=>{const w=b.style.width;b.style.width=oldBars[i];requestAnimationFrame(()=>requestAnimationFrame(()=>b.style.width=w))})};
const firstVisible=()=>{const top=listEl.getBoundingClientRect().top;for(const e of listEl.children){const r=e.getBoundingClientRect();if(r.bottom>top+1)return{el:e,off:r.top-top}}return null};
const restore=a=>{if(!a||!a.el.isConnected)return;const top=listEl.getBoundingClientRect().top;const d=a.el.getBoundingClientRect().top-top-a.off;if(Math.abs(d)>.5)listEl.scrollTop+=d};
const emptyHTML=m=>{if(m==='offline')return'<div class="lv-empty"><span class="lv-emk" aria-hidden="true">'+logo()+'</span><h3>DIALED Live</h3><p>'+(window.DIALED_NATIVE_BACKEND?'Connect to the internet to see official updates from the DIALED team.':'Official updates from DIALED appear here in the DIALED app.')+'</p></div>';
  if(m==='failed')return'<div class="lv-empty"><span class="lv-emk" aria-hidden="true">'+logo()+'</span><h3>Can’t reach Live</h3><p>Check your connection, then try again.</p><button class="lv-btn ghost" data-a="retry">Try again</button></div>';
  return'<div class="lv-empty"><span class="lv-emk" aria-hidden="true">'+logo()+'</span><h3>You’re connected.</h3><p>Official updates from DIALED will appear here.</p>'+(S.admin?'<button class="lv-btn" data-a="first">'+IC.plus.replace('<svg','<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round"')+'Publish the first broadcast</button>':'')+'</div>'};
const renderPin=()=>{if(!root)return;const b=$('#lvPin',root);if(!b)return;const P=sorted().filter(p=>p.pinned&&!isFuture(p));if(!P.length){b.hidden=true;return}
  const p=P[P.length-1];b.dataset.id=p.id;b.querySelector('span').textContent=(p.title||p.body||(p.meta&&(p.meta.name||p.meta.label))||KINDS[p.kind].n).replace(/\s+/g,' ').slice(0,90);
  const el=listEl&&listEl.querySelector('[data-key="'+p.id+'"]');let vis=false;if(el){const r=el.getBoundingClientRect(),lr=listEl.getBoundingClientRect();vis=r.bottom>lr.top+40&&r.top<lr.bottom-40}b.hidden=vis};

/* live countdowns + voice ticking */
let tickT=0;
const tickers=()=>{clearInterval(tickT);if(!root||!$('[data-cd]',root))return;tickT=setInterval(()=>{if(!S.open)return clearInterval(tickT);
  $$('[data-cd]',root).forEach(e=>{const at=e.dataset.cd;if(new Date(at)<=new Date()){if(!e.classList.contains('live')){const p=S.posts.get(e.closest('[data-id]')&&e.closest('[data-id]').dataset.id);if(p)e.outerHTML=cdHTML(p)}return}
    const P=cdParts(at);$$('b',e).forEach((b,i)=>{const v=String(P[i]).padStart(2,'0');if(b.textContent!==v)b.textContent=v})})},1000)};

/* ---------------------------------------------------------------- data flow */
const applyFeed=(F,replace)=>{if(replace){S.posts.clear()}F.posts.forEach(p=>S.posts.set(p.id,p));
  F.counts.forEach(c=>setCnt(c.target_id,c.k,c.n));F.posts.forEach(p=>{if(!S.mine.has(p.id))S.mine.set(p.id,new Set())});
  F.mine.forEach(m=>{const s=S.mine.get(m.target_id)||new Set();s.add(m.emoji);S.mine.set(m.target_id,s)});
  F.votes.forEach(v=>S.votes.set(v.post_id,v.opt));
  const R={};F.recent.forEach(r=>{const a=R[r.post_id]=R[r.post_id]||[];if(!a.includes(r.user_id)&&!blocked().includes(r.user_id)&&a.length<3)a.push(r.user_id)});for(const k in R)S.recent.set(k,R[k]);
  S.hasMore=F.posts.length>=30;return ensureProfiles(F.recent.map(r=>r.user_id))};
const load=async()=>{S.be=pickBE();if(!S.be){S.ready=false;renderAll();return}
  try{if(!S.me){const I=await S.be.init();S.me=I.me;S.admin=!!I.admin;S.banned=!!I.banned;S.info=I.info||{};if(I.info&&I.info.online!=null)S.online=I.info.online}
    const F=await S.be.feed();await applyFeed(F,true);S.ready=true;S.failed=false;
    if(!S.sub&&S.be.subscribe)S.sub=S.be.subscribe({post:onPost,count:onCount,reply:onReply})}
  catch(e){console.warn('live',e);S.failed=!S.ready;S.ready=true}
  renderAll({bottom:true});entry()};
const renderAll=o=>{renderHead();renderList(o);renderComp()};
let postT={};
const onPost=(row,ev)=>{if(!row||!row.id)return;clearTimeout(postT[row.id]);postT[row.id]=setTimeout(async()=>{let p=null;try{p=await S.be.post(row.id)}catch(_){}
  const was=S.posts.has(row.id);if(!p||p.deleted_at){S.posts.delete(row.id)}else{S.posts.set(p.id,p);if(!S.mine.has(p.id))S.mine.set(p.id,new Set())}
  if(p&&!was&&!isFuture(p)){if(S.open){if(!nearBottom()){const n=$('#lvNew',root);n.hidden=false}}else{toast('New on DIALED Live');haptic('light')}}
  renderList({bottom:p&&!was&&nearBottom()});entry()},250)};
let cntQ=new Map(),cntT=0;
const onCount=row=>{if(!row||!row.target_id)return;cntQ.set(row.target_id+'|'+row.k,row);clearTimeout(cntT);cntT=setTimeout(()=>{cntQ.forEach(r=>setCnt(r.target_id,r.k,r.n));cntQ.clear();
  if(S.open){renderList({quiet:true});if(S.thread)renderThread({quiet:true})}},180)};
let repT=0;
const onReply=()=>{clearTimeout(repT);repT=setTimeout(()=>{if(S.thread)loadThread(S.thread,{quiet:true})},300)};

/* unread + the entry points elsewhere in the app (Compete card, Today chip, header button) */
const entry=()=>{try{window.dispatchEvent(new Event('dlive:entry'))}catch(_){}const L=sorted().filter(p=>!isFuture(p));const seen=store.get('lvSeen',0);const last=L[L.length-1];
  const u=L.filter(p=>new Date(p.publish_at).getTime()>seen).length;
  const sub=!S.be?'Official updates from the DIALED team':last?(last.title||last.body||(last.meta&&(last.meta.name||last.meta.label||last.meta.goal))||KINDS[last.kind].eye||'New update').replace(/\s+/g,' ').trim().slice(0,70):S.admin?'Publish your first broadcast':'You’re connected. Updates land here.';
  const c=document.getElementById('cchat');if(c){const sm=c.querySelector('small');if(sm)sm.textContent=sub;const b=c.querySelector('.chu');if(b){b.textContent=u>9?'9+':u;b.hidden=!u}}
  const t=document.getElementById('tchat');if(t){t.hidden=!u;const sm=t.querySelector('small');if(u&&sm)sm.textContent=sub}
  const lb=document.getElementById('livebtn');if(lb){lb.classList.toggle('ndot',u>0);lb.setAttribute('aria-label',u?'DIALED Live, '+u+' new':'DIALED Live')}};
const markSeen=()=>{const L=sorted().filter(p=>!isFuture(p));if(L.length)store.set('lvSeen',Math.max(store.get('lvSeen',0),new Date(L[L.length-1].publish_at).getTime()));entry()};

/* presence: one ping a minute while the app is in front */
let pingT=0;
const ping=async()=>{if(!S.be||document.hidden)return;if(!S.me){try{const I=await S.be.init();S.me=I.me;S.admin=!!I.admin;S.info=I.info||{}}catch(_){return}}
  const n=await S.be.ping();if(n!=null){S.online=n;if(S.open)renderHead()}};
const startPing=()=>{clearInterval(pingT);S.be=S.be||pickBE();if(!S.be)return;ping();pingT=setInterval(ping,60000)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)ping()});

/* ---------------------------------------------------------------- actions */
const sparks=(el)=>{if(RM()||!el)return;const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  for(let i=0;i<8;i++){const s=document.createElement('i');s.className='lv-spark';s.style.left=x+'px';s.style.top=y+'px';root.appendChild(s);
    const a=i/8*Math.PI*2+Math.random()*.4,d=18+Math.random()*14;s.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px) scale(.2)`,opacity:0}],{duration:520+Math.random()*200,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=()=>s.remove()}};
let rxBusy=new Set();
const react=async(t,kind,e,src)=>{if(!S.be||!S.me){toast('Connect to the internet to react');return}if(!rxOK(e))return;
  if(rxLocked(e)){toast(rxName(e)+' unlocks at Level '+RXI[e].lvl);haptic('light');return}
  const key=t+e;if(rxBusy.has(key))return;const m=mineOf(t);const on=!m.has(e);if(on&&m.size>=3){toast('Up to 3 reactions each');return}
  rxBusy.add(key);on?m.add(e):m.delete(e);S.mine.set(t,m);setCnt(t,'rx:'+e,cnt(t,'rx:'+e)+(on?1:-1));
  haptic(on?(RXI[e]?'med':'light'):'sel');rerenderTarget(t,kind);
  if(on){const b=root.querySelector('[data-a="rx"][data-t="'+t+'"][data-e="'+CSS.escape(e)+'"]');if(b){b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop');if(RXI[e])sparks(b)}}
  try{await S.be.react(t,kind,e,on)}catch(err){on?m.delete(e):m.add(e);setCnt(t,'rx:'+e,cnt(t,'rx:'+e)+(on?-1:1));rerenderTarget(t,kind);toast(/3 reactions/.test(err.message)?'Up to 3 reactions each':/Slow down/.test(err.message)?'Slow down a little':'Couldn’t save that reaction')}
  rxBusy.delete(key)};
const rerenderTarget=(t,kind)=>{if(kind==='post'){renderList({quiet:true});if(S.thread===t)renderOrig()}else renderThread({quiet:true})};
const vote=async(p,o)=>{if(!S.be||!S.me)return toast('Connect to the internet to vote');if(S.votes.has(p.id))return;if(p.meta.closes&&new Date(p.meta.closes)<new Date())return toast('This poll has closed');
  S.votes.set(p.id,o);setCnt(p.id,'vote:'+o,cnt(p.id,'vote:'+o)+1);setCnt(p.id,'votes',cnt(p.id,'votes')+1);haptic('med');renderList({quiet:true});
  try{await S.be.vote(p.id,o)}catch(e){if(!/duplicate/i.test(e.message)){S.votes.delete(p.id);setCnt(p.id,'vote:'+o,cnt(p.id,'vote:'+o)-1);setCnt(p.id,'votes',cnt(p.id,'votes')-1);renderList({quiet:true});toast(/closed/.test(e.message)?'This poll has closed':'Couldn’t save your vote')}}};
const join=async(p,on)=>{if(!S.be||!S.me)return toast('Connect to the internet to join');
  if(on){S.votes.set(p.id,0);setCnt(p.id,'join',cnt(p.id,'join')+1);haptic('heavy')}else{S.votes.delete(p.id);setCnt(p.id,'join',cnt(p.id,'join')-1);haptic('sel')}renderList({quiet:true});
  try{on?await S.be.vote(p.id,0):await S.be.leave(p.id);if(on)toast('You’re in. Progress counts from today')}catch(e){if(on&&/duplicate/i.test(e.message))return;on?S.votes.delete(p.id):S.votes.set(p.id,0);setCnt(p.id,'join',cnt(p.id,'join')+(on?-1:1));renderList({quiet:true});toast(/ended/.test(e.message)?'This challenge has ended':'Couldn’t update the challenge')}};

/* voice playback */
let audio=null,audEl=null,audRAF=0;
const playVoice=el=>{const url=el.dataset.voice;if(audio&&audEl===el){if(audio.paused){audio.play()}else{audio.pause()}return}
  if(audio){audio.pause();resetVoice(audEl)}audio=new Audio(url);audEl=el;audio.play().catch(()=>toast('Couldn’t play that voice message'));
  const bars=$$('.lv-wave i',el),btn=$('.lv-play',el),t=$('time',el);btn.innerHTML=IC.pause;
  audio.onpause=()=>{btn.innerHTML=IC.play};audio.onplay=()=>{btn.innerHTML=IC.pause};audio.onended=()=>resetVoice(el);
  const step=()=>{if(!audio||audEl!==el)return;const f=audio.duration?audio.currentTime/audio.duration:0;bars.forEach((b,i)=>b.classList.toggle('on',i/bars.length<=f));if(audio.duration)t.textContent=dur(audio.duration-audio.currentTime);audRAF=requestAnimationFrame(step)};step()};
const resetVoice=el=>{cancelAnimationFrame(audRAF);if(!el)return;$$('.lv-wave i',el).forEach(b=>b.classList.remove('on'));const b=$('.lv-play',el);if(b)b.innerHTML=IC.play;if(audEl===el){audio=null;audEl=null}};

/* ---------------------------------------------------------------- sheets */
let sheetClose=null;
const sheet=(html,onClick)=>{closeSheet(true);const scrim=document.createElement('div');scrim.className='lv-scrim';const sh=document.createElement('div');sh.className='lv-sheet';sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');
  sh.innerHTML='<div class="lv-grab" aria-hidden="true"></div>'+html;root.append(scrim,sh);requestAnimationFrame(()=>{scrim.classList.add('on');sh.classList.add('on')});
  const close=()=>{scrim.classList.remove('on');sh.classList.remove('on');setTimeout(()=>{scrim.remove();sh.remove()},RM()?0:380);sheetClose=null};
  scrim.onclick=close;sh.addEventListener('click',e=>onClick&&onClick(e,close,sh));
  /* drag down to dismiss */
  let y0=null,dy=0;sh.addEventListener('touchstart',e=>{if(sh.scrollTop<=0){y0=e.touches[0].clientY;dy=0;sh.style.transition='none'}},{passive:true});
  sh.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);sh.style.transform='translate3d(0,'+dy+'px,0)'},{passive:true});
  sh.addEventListener('touchend',()=>{if(y0==null)return;sh.style.transition='';sh.style.transform='';if(dy>90)close();y0=null});
  sheetClose=close;sh.tabIndex=-1;setTimeout(()=>sh.focus({preventScroll:true}),60);return sh};
const closeSheet=now=>{if(sheetClose){if(now){$$('.lv-scrim,.lv-sheet',root).forEach(e=>e.remove());sheetClose=null}else sheetClose()}};
const rxPicker=(t,kind)=>{const m=mineOf(t);const lv=myLevel().lvl;
  sheet('<h3>React</h3><div class="lv-rxg">'+RX.map(r=>{const lock=lv<r.lvl;return'<button class="lv-rxt'+(m.has(r.id)?' on':'')+(lock?' lock':'')+'" data-e="'+r.id+'" aria-label="'+esc(r.n)+(lock?', unlocks at Level '+r.lvl:'')+'">'+rxSvg(r.id)+'<span>'+esc(r.n)+(lock?'<small>Level '+r.lvl+'</small>':'')+'</span></button>'}).join('')+'</div>'
   +'<h4>Classic</h4><div class="lv-std">'+STD.map(e=>'<button data-e="'+e+'" class="'+(m.has(e)?'on':'')+'" aria-label="React '+e+'">'+e+'</button>').join('')+'</div>'
   +'<p class="lv-note">Champion and Elite unlock as you level up. Up to 3 reactions each.</p>',
   (e,close)=>{const b=e.target.closest('[data-e]');if(!b)return;const em=b.dataset.e;if(rxLocked(em)){toast(rxName(em)+' unlocks at Level '+RXI[em].lvl);haptic('light');return}close();setTimeout(()=>react(t,kind,em),RM()?0:200)})};
const notifSheet=()=>{const cur=store.get('liveMode','all');const native=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const row=(m,t,s,ic)=>'<button class="lv-row'+(cur===m?' on':'')+'" data-m="'+m+'" role="radio" aria-checked="'+(cur===m)+'">'+ic+'<div>'+t+'<small>'+s+'</small></div><i class="rad"></i></button>';
  sheet('<h3>Notifications</h3><div role="radiogroup" aria-label="DIALED Live notifications">'+row('all','Every broadcast','Get notified whenever the team posts.',IC.bell)+row('important','Pinned & big drops','Only pinned posts, new features, skins and countdowns.',IC.star)+row('off','Off','Check DIALED Live when you like.',IC.bellOff)+'</div>'
   +(native?'':'<p class="lv-note">Notifications arrive in the DIALED iPhone app. Your choice is saved for when you use it.</p>'),
   async(e,close,sh)=>{const b=e.target.closest('[data-m]');if(!b)return;const m=b.dataset.m;$$('[data-m]',sh).forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)});haptic('sel');
     store.set('liveMode',m);let ok=true;try{if(window.__liveMode)ok=await window.__liveMode(m)}catch(_){}renderHead();
     if(ok===false){toast('Allow notifications for DIALED in Settings first')}else toast(m==='off'?'DIALED Live notifications off':m==='important'?'Only pinned posts and big drops':'You’ll hear about every broadcast');setTimeout(close,250)})};
const infoSheet=async()=>{const st=I=>'<div class="lv-stats"'+(SHOW_ONLINE?'':' style="grid-template-columns:1fr 1fr"')+'><div><b>'+(I.members!=null?fmtN(I.members):'–')+'</b><small>Members</small></div>'+(SHOW_ONLINE?'<div><b>'+(I.online!=null?fmtN(I.online):'–')+'</b><small>Online</small></div>':'')+'<div><b>'+(I.posts!=null?fmtN(I.posts):'–')+'</b><small>Updates</small></div></div>';
  const sh=sheet('<div class="lv-info"><span class="lv-emk" aria-hidden="true">'+logo()+'</span><h3>DIALED Live</h3><p>The official channel from the DIALED team: drops, challenges, polls and news. Every update has its own thread for the community.</p><div class="lv-st">'+st({...S.info,online:S.online})+'</div>'
   +'<div class="lv-rules"><h4>House rules</h4><ul><li><i></i><span><b>Keep it clean.</b> No swearing, slurs or threats.</span></li><li><i></i><span><b>Respect every rank.</b> Everyone started at Level 1.</span></li><li><i></i><span><b>No spam or selling.</b> Long-press any reply to report it.</span></li></ul></div>'
   +(S.admin?'<p class="lv-note">You’re a DIALED admin. You can publish, pin, schedule, and moderate threads.</p>':'')+'</div>');
  if(S.be)try{const I=await S.be.info();S.info=I;if(I.online!=null)S.online=I.online;const b=sh.querySelector('.lv-st');if(b)b.innerHTML=st(I);renderHead()}catch(_){}};
const postMenu=p=>{sheet('<h3>Manage update</h3><button class="lv-row" data-x="pin">'+IC.pin+'<div>'+(p.pinned?'Unpin':'Pin to top')+'<small>'+(p.pinned?'Remove it from the pinned bar.':'Shows in the pinned bar for everyone.')+'</small></div></button>'
  +'<button class="lv-row" data-x="replies">'+IC.reply+'<div>'+(p.meta&&p.meta.replies==='off'?'Turn replies on':'Turn replies off')+'</div></button>'
  +'<button class="lv-row red" data-x="del">'+IC.trash+'<div>Delete update<small>Removes it for everyone. This can’t be undone.</small></div></button>',
  async(e,close)=>{const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;
    if(x==='del'){if(b.dataset.arm!=='1'){b.dataset.arm='1';b.querySelector('div').firstChild.textContent='Tap again to delete';haptic('med');return}close();try{await S.be.remove(p.id);S.posts.delete(p.id);renderList({quiet:true});entry();toast('Deleted')}catch(_){toast('Couldn’t delete')}return}
    close();try{const patch=x==='pin'?{pinned:!p.pinned}:{meta:{...p.meta,replies:p.meta&&p.meta.replies==='off'?'on':'off'}};const np=await S.be.update(p.id,patch);S.posts.set(np.id,np);renderList({quiet:true});haptic('light');toast(x==='pin'?(np.pinned?'Pinned':'Unpinned'):(np.meta.replies==='off'?'Replies off':'Replies on'))}catch(_){toast('Couldn’t update')}})};

/* ---------------------------------------------------------------- thread */
const openThread=async(id,focus)=>{const p=S.posts.get(id);if(!p)return;S.thread=id;S.th={replies:[],counts:[],parent:null,loaded:false};
  const th=$('#lvTh',root);th.innerHTML='<div class="lv-hd"><button class="lv-ib" data-a="thback" aria-label="Back to DIALED Live">'+IC.back+'</button><div class="lv-id"><div class="lv-ttl"><h2>Thread</h2><p class="lv-sub" id="lvThSub">&nbsp;</p></div></div></div>'
   +'<div class="lv-thl" id="lvThl"><div class="lv-orig" id="lvOrig"></div><div id="lvReps"><div class="lv-skel"><i></i><i></i></div></div></div><div class="lv-tc" id="lvTc"></div>';
  th.hidden=false;requestAnimationFrame(()=>requestAnimationFrame(()=>th.classList.add('on')));haptic('light');
  renderOrig();renderTC();if(S.unsubTh)S.unsubTh();if(S.sub&&S.sub.thread)S.unsubTh=S.sub.thread(id);
  await loadThread(id);if(focus)setTimeout(()=>{const i=$('#lvTin',root);i&&i.focus()},RM()?0:420)};
const closeThread=()=>{const th=$('#lvTh',root);if(!th||th.hidden)return;th.classList.remove('on');if(S.unsubTh){S.unsubTh();S.unsubTh=null}S.thread=null;setTimeout(()=>{th.hidden=true;th.innerHTML=''},RM()?0:430);renderList({quiet:true})};
const loadThread=async(id,o={})=>{if(!S.be)return;try{const T=await S.be.thread(id);if(S.thread!==id)return;S.th.replies=T.replies;S.th.loaded=true;T.counts.forEach(c=>setCnt(c.target_id,c.k,c.n));
  T.replies.forEach(r=>{if(!S.mine.has(r.id))S.mine.set(r.id,new Set())});T.mine.forEach(m=>{const s=S.mine.get(m.target_id)||new Set();s.add(m.emoji);S.mine.set(m.target_id,s)});
  await ensureProfiles(T.replies.map(r=>r.user_id));const vis=T.replies.filter(r=>!r.hidden||S.admin||r.user_id===S.me).length;setCnt(id,'reply',Math.max(cnt(id,'reply'),T.replies.filter(r=>!r.hidden).length));
  const R=[];[...T.replies].reverse().forEach(r=>{if(!R.includes(r.user_id)&&R.length<3&&!blocked().includes(r.user_id))R.push(r.user_id)});S.recent.set(id,R);
  renderThread({...o,first:!o.quiet});void vis}catch(e){const b=$('#lvReps',root);if(b)b.innerHTML='<div class="lv-thempty"><b>Can’t load replies</b><p>Check your connection and try again.</p></div>'}};
const renderOrig=()=>{const o=$('#lvOrig',root),p=S.posts.get(S.thread);if(!o||!p)return;o.innerHTML=authorHTML(p).replace(/<button class="lv-dots"[\s\S]*?<\/button>/,'')+eyebrow(p)+bodyHTML(p)+'<div class="lv-ft">'+pillsHTML(p.id,'post')+'</div>';
  const s=$('#lvThSub',root);if(s){const n=cnt(p.id,'reply');s.textContent=n?fmtN(n)+' repl'+(n===1?'y':'ies'):'Start the conversation'}};
const rankHTML=r=>r.rank?'<span class="lv-rk" title="Level '+r.rank+'">'+HEX+r.rank+'</span>':'';
const replyHTML=(r,child)=>{const B=blocked();if(B.includes(r.user_id))return'';const team=r.is_team;const p=S.profiles[r.user_id]||{};
  const parent=r.parent_id&&S.th.replies.find(x=>x.id===r.parent_id);
  return'<div class="lv-r'+(child?' child':'')+(r.highlighted?' hl':'')+(r.hidden?' hid':'')+'" data-rid="'+r.id+'" data-uid="'+r.user_id+'">'+pav(r.user_id)
   +'<div class="lv-rb"><div class="lv-rh"><b>'+esc(pname(r.user_id))+'</b>'+(p.verified?VERI:'')+rankHTML(r)+'<time datetime="'+esc(r.created_at)+'">'+rel(r.created_at)+'</time></div>'
   +'<div class="lv-rx">'+(parent&&child?'<span class="at">@'+esc(pname(parent.user_id))+'</span> ':'')+text(r.body||'')+'</div>'
   +(r.gif&&r.gif.u&&/^https:\/\/media\d?\.giphy\.com\//.test(r.gif.u)?'<img class="lv-gif" src="'+esc(r.gif.u)+'" alt="GIF" loading="lazy">':'')
   +(r.founder_liked?'<div class="lv-rflag"><svg viewBox="0 0 24 24" style="fill:rgb(var(--g))"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/></svg>Liked by DIALED</div>':'')
   +(r.highlighted?'<div class="lv-rflag">'+IC.star.replace('<svg','<svg style="fill:none;stroke:currentColor;stroke-width:2"')+'Highlighted by DIALED</div>':'')
   +(r.hidden?'<div class="lv-rflag" style="color:var(--t3)">Hidden after reports'+(S.admin?' · only admins and the author see this':'')+'</div>':'')
   +'<div class="lv-ract">'+pillsHTML(r.id,'reply',4)+'<button class="lv-lnk" data-a="rreply">Reply</button><button class="lv-dots" data-a="rmore" aria-label="More options">'+IC.dots+'</button></div></div></div>'};
const renderThread=(o={})=>{const box=$('#lvReps',root);if(!box)return;renderOrig();const T=S.th.replies;
  if(!S.th.loaded)return;const tl=$('#lvThl',root);const stick=tl.scrollHeight-tl.scrollTop-tl.clientHeight<120;const keep=tl.scrollTop;
  if(!T.length){box.innerHTML='<div class="lv-thempty"><b>Be first in.</b><p>'+(S.posts.get(S.thread)&&S.posts.get(S.thread).meta.replies==='off'?'Replies are off for this update.':'Share what you think. Keep it clean and keep it real.')+'</p></div>';renderTC();return}
  const pins=T.filter(r=>r.pinned),top=T.filter(r=>!r.parent_id||!T.some(x=>x.id===r.parent_id));const kids=id=>T.filter(r=>r.parent_id===id);
  let h='';if(pins.length)h+='<div class="lv-sec">'+IC.pin+'Pinned by DIALED</div>'+pins.map(r=>replyHTML(r)).join('');
  h+='<div class="lv-sec">'+fmtN(T.filter(r=>!r.hidden).length)+' repl'+(T.length===1?'y':'ies')+'</div>';
  top.forEach(r=>{if(r.pinned)return;h+=replyHTML(r);const walk=(id,d)=>kids(id).forEach(k=>{h+=replyHTML(k,true);if(d<6)walk(k.id,d+1)});walk(r.id,0)});
  box.innerHTML=h;if(o.quiet||o.keep)$$('.lv-r',box).forEach(e=>e.style.animation='none');
  if(o.first)tl.scrollTop=0;else if(stick&&!o.noscroll)tl.scrollTop=tl.scrollHeight;else tl.scrollTop=keep;renderTC()};
const renderTC=()=>{const tc=$('#lvTc',root);if(!tc)return;const p=S.posts.get(S.thread);
  if(!S.be){tc.innerHTML='<div class="lv-cbox"><p class="lv-ro">Connect to the internet to join the thread.</p></div>';return}
  if(S.banned){tc.innerHTML='<div class="lv-cbox"><p class="lv-ro">You can’t reply in DIALED Live right now.</p></div>';return}
  if(p&&p.meta&&p.meta.replies==='off'&&!S.admin){tc.innerHTML='<div class="lv-cbox"><p class="lv-ro">Replies are off for this update.</p></div>';return}
  const par=S.th.parent&&S.th.replies.find(r=>r.id===S.th.parent);
  if($('#lvTin',root)){const rt=$('.lv-rto',tc);rt.hidden=!par;if(par)rt.querySelector('b').textContent=pname(par.user_id);return}
  tc.innerHTML='<div class="lv-cbox"><div class="lv-rto"'+(par?'':' hidden')+'>Replying to <b>'+(par?esc(pname(par.user_id)):'')+'</b><button data-a="rtox" aria-label="Cancel reply">×</button></div><div class="lv-crow"><textarea class="lv-in" id="lvTin" rows="1" maxlength="500" placeholder="Add to the thread" aria-label="Reply"></textarea><button class="lv-send" data-a="tsend" aria-label="Send reply" disabled>'+IC.send+'</button></div></div>';
  const ta=$('#lvTin',root);ta.addEventListener('input',()=>{grow(ta);$('[data-a="tsend"]',root).disabled=!ta.value.trim()});
  ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!('ontouchstart' in window)){e.preventDefault();sendReply()}})};
const grow=ta=>{ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,150)+'px'};
let lastReply=0;
const sendReply=async()=>{const ta=$('#lvTin',root);if(!ta)return;const x=ta.value.trim();if(!x)return;
  if(D().replyBad&&D().replyBad(x)){toast('Keep it clean. No swearing or violent words.');haptic('heavy');return}
  if(Date.now()-lastReply<6000){toast('Slow down a little, then try again');return}
  const btn=$('[data-a="tsend"]',root);btn.disabled=true;const id=S.thread,parent=S.th.parent;
  const tmp={id:'tmp'+Date.now(),post_id:id,user_id:S.me,body:x,parent_id:parent,rank:myLevel().lvl,created_at:new Date().toISOString()};
  S.th.replies.push(tmp);S.mine.set(tmp.id,new Set());ta.value='';grow(ta);S.th.parent=null;await ensureProfiles([S.me]);renderThread();haptic('light');
  try{const r=await S.be.reply(id,x,parent,myLevel().lvl);lastReply=Date.now();const i=S.th.replies.indexOf(tmp);if(i>=0)S.th.replies[i]=r;S.mine.set(r.id,new Set());setCnt(id,'reply',cnt(id,'reply')+1);
    const R=S.recent.get(id)||[];if(!R.includes(S.me))S.recent.set(id,[S.me,...R].slice(0,3));renderThread({quiet:true});renderList({quiet:true})}
  catch(e){S.th.replies=S.th.replies.filter(r=>r!==tmp);renderThread({quiet:true});ta.value=x;grow(ta);
    toast(/clean/i.test(e.message)?'Keep it clean. No swearing or violent words.':/Slow down/.test(e.message)?'Slow down a little, then try again':/already said/.test(e.message)?'You already said that':/can.t reply/.test(e.message)?'You can’t reply in DIALED Live right now':'Couldn’t send your reply')}
  btn.disabled=!ta.value.trim()};
const replyMenu=r=>{const mine=r.user_id===S.me;const A=S.admin;
  const rows=[];if(!mine)rows.push(['report',IC.report,'Report','Tell the DIALED team something’s wrong.']);if(!mine)rows.push(['block',IC.block,'Block '+pname(r.user_id),'You won’t see their replies.']);
  if(mine||A)rows.push(['del',IC.trash,mine?'Delete reply':'Remove reply',mine?'':'Deletes it for everyone.',1]);
  if(A){rows.unshift(['like',IC.heart,r.founder_liked?'Remove DIALED like':'Like as DIALED',''],['hl',IC.star,r.highlighted?'Remove highlight':'Highlight reply','Lights it up for everyone.'],['pin',IC.pin,r.pinned?'Unpin reply':'Pin to top of thread',''],['hide',IC.eyeOff,r.hidden?'Unhide':'Hide reply','Only you and the author will see it.']);if(!mine)rows.push(['ban',IC.ban,'Ban from Live','Hides all their replies and stops new ones.',1])}
  sheet('<h3>'+(A?'Moderate':'Reply')+'</h3>'+rows.map(x=>'<button class="lv-row'+(x[4]?' red':'')+'" data-x="'+x[0]+'">'+x[1]+'<div>'+esc(x[2])+(x[3]?'<small>'+esc(x[3])+'</small>':'')+'</div></button>').join(''),
   async(e,close,sh)=>{const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;
    if(x==='report'){sh.innerHTML='<div class="lv-grab"></div><h3>Report reply</h3>'+[['spam','Spam or selling'],['harass','Bullying or harassment'],['hate','Hate or threats'],['sexual','Sexual content'],['other','Something else']].map(z=>'<button class="lv-row" data-rr="'+z[0]+'">'+IC.flag+'<div>'+z[1]+'</div></button>').join('');
      sh.onclick=async ev=>{const q=ev.target.closest('[data-rr]');if(!q)return;close();try{await S.be.report(r.id,q.dataset.rr);toast('Thanks. The DIALED team will take a look')}catch(_){toast('Couldn’t send report')}};return}
    if(x==='block'){close();const B=blocked();if(!B.includes(r.user_id)){B.push(r.user_id);store.set('blocked',B);const N=store.get('blockedNames',{})||{};N[r.user_id]=pname(r.user_id);store.set('blockedNames',N)}renderThread({keep:true,noscroll:true});toast('Blocked. Unblock any time in Settings');return}
    if((x==='del'||x==='ban')&&b.dataset.arm!=='1'){b.dataset.arm='1';b.querySelector('div').firstChild.textContent=x==='ban'?'Tap again to ban':'Tap again to delete';haptic('med');return}
    close();try{
      if(x==='del'){if(mine)await S.be.delReply(r.id);else await S.be.mod(r.id,'remove');S.th.replies=S.th.replies.filter(z=>z.id!==r.id);setCnt(S.thread,'reply',cnt(S.thread,'reply')-1);toast('Removed')}
      else if(x==='ban'){await S.be.ban(r.user_id,true);S.th.replies.forEach(z=>{if(z.user_id===r.user_id)z.hidden=true});toast('Banned from DIALED Live')}
      else{const act={like:r.founder_liked?'unlike':'like',hl:r.highlighted?'unhighlight':'highlight',pin:r.pinned?'unpin':'pin',hide:r.hidden?'unhide':'hide'}[x];await S.be.mod(r.id,act);
        const f={like:'founder_liked',hl:'highlighted',pin:'pinned',hide:'hidden'}[x];r[f]=!r[f];haptic('med')}
      renderThread({keep:true,noscroll:true});renderList({quiet:true})}catch(_){toast('Couldn’t do that')}})};

/* ---------------------------------------------------------------- owner composer */
const FORM={
 media:()=>'<div class="lv-thumbs" id="lvThumbs"></div>',
 voice:()=>'<div class="lv-rec"><button class="lv-recb" data-a="rec" aria-label="Record">'+IC.mic.replace('<svg','<svg style="fill:none;stroke:#fff;stroke-width:2"')+'</button><div class="lv-wave" id="lvRecW">'+waveHTML([],32).replace(/height:\d+%/g,'height:12%')+'</div><time id="lvRecT">0:00</time></div>',
 link:()=>'<input class="lv-f" data-f="url" type="url" inputmode="url" placeholder="https://" autocomplete="off"><input class="lv-f" data-f="label" placeholder="Link title (optional)" maxlength="80">',
 poll:()=>'<div class="lv-flab">Options</div><div id="lvOpts">'+[0,1].map(i=>'<input class="lv-f" data-opt maxlength="80" placeholder="Option '+(i+1)+'" style="margin-bottom:8px">').join('')+'</div><div class="lv-f2"><button type="button" class="lv-tog" data-a="addopt">'+IC.plus+'Add option</button><select class="lv-f" data-f="closes"><option value="">No end time</option><option value="24">Closes in 24h</option><option value="72">Closes in 3 days</option><option value="168">Closes in 7 days</option></select></div>',
 challenge:()=>'<input class="lv-f" data-f="title" maxlength="120" placeholder="Challenge name, e.g. 5-Day Lock-In"><div class="lv-f2"><select class="lv-f" data-f="metric">'+Object.entries(METRICS).map(([k,v])=>'<option value="'+k+'">'+v[0].toUpperCase()+v.slice(1)+'</option>').join('')+'</select><input class="lv-f" data-f="target" type="number" min="1" max="999" inputmode="numeric" placeholder="Target, e.g. 5"></div><div class="lv-flab">Ends</div><input class="lv-f" data-f="ends" type="datetime-local">',
 feature:()=>'<input class="lv-f" data-f="title" maxlength="120" placeholder="Feature name"><div class="lv-f2"><select class="lv-f" data-f="tab"><option value="">No button</option><option value="today">Open Today</option><option value="meals">Open Food</option><option value="train">Open Train</option><option value="compete">Open Compete</option><option value="log">Open Stats</option></select><input class="lv-f" data-f="cta" maxlength="24" placeholder="Button text"></div><div class="lv-thumbs" id="lvThumbs"></div>',
 skin:()=>'<select class="lv-f" data-f="skin">'+(D().skins?D().skins():[]).map(k=>'<option value="'+esc(k.id)+'">'+esc(k.name)+'</option>').join('')+'</select><input class="lv-f" data-f="title" maxlength="120" placeholder="Headline (optional)"><input class="lv-f" data-f="when" maxlength="40" placeholder="Label, e.g. Drops Friday">',
 countdown:()=>'<input class="lv-f" data-f="title" maxlength="120" placeholder="What’s coming"><div class="lv-flab">Counts down to</div><input class="lv-f" data-f="at" type="datetime-local">',
 founder:()=>'<div class="lv-f2"><input class="lv-f" data-f="from" maxlength="40" placeholder="Your name"><input class="lv-f" data-f="role" maxlength="30" placeholder="Co-founder"></div>',
 milestone:()=>'<div class="lv-f2"><input class="lv-f" data-f="value" maxlength="12" placeholder="10,000"><input class="lv-f" data-f="label" maxlength="80" placeholder="workouts logged"></div>'};
const PLACE={text:'Write a broadcast',media:'Add a caption',voice:'Add a note (optional)',link:'Say something about it',poll:'Ask a question',challenge:'Describe the challenge',feature:'What’s new and why it matters',skin:'Tease the drop',countdown:'Add details (optional)',founder:'Write your note',milestone:'Add context (optional)'};
const renderComp=()=>{if(!root)return;const c=$('#lvComp',root);if(!c)return;root.classList.toggle('member',!S.admin);if(!S.admin||!S.be){c.hidden=true;return}c.hidden=false;
  if(c.dataset.built)return;c.dataset.built=1;
  c.innerHTML='<div class="lv-cbox"><div class="lv-crow"><button class="lv-plus" data-a="tools" aria-label="Broadcast tools" aria-expanded="false">'+IC.plus+'</button><textarea class="lv-in" id="lvIn" rows="1" maxlength="4000" placeholder="Write a broadcast" aria-label="Broadcast"></textarea><button class="lv-send" data-a="publish" aria-label="Publish" disabled>'+IC.send+'</button></div>'
   +'<div class="lv-tools"><div class="lv-kinds" role="tablist">'+Object.entries(KINDS).map(([k,v])=>'<button class="lv-kind'+(k==='text'?' on':'')+'" data-kind="'+k+'" role="tab" aria-selected="'+(k==='text')+'">'+(v.ic||IC.quote.replace(/M5 18[^"]+/,'M5 7h14M5 12h14M5 17h9'))+v.n+'</button>').join('')+'</div>'
   +'<div class="lv-form" id="lvForm"></div><div class="lv-opts"><button class="lv-tog" data-a="tpin" aria-pressed="false">'+IC.pin+'Pin</button><button class="lv-tog" data-a="tsched" aria-pressed="false">'+IC.cal+'<span>Schedule</span></button><button class="lv-tog" data-a="tmedia">'+IC.image+'Media</button></div>'
   +'<div class="lv-form" id="lvSched" hidden><input class="lv-f" type="datetime-local" id="lvWhen" aria-label="Publish at"></div><p class="lv-err" id="lvErr" hidden></p></div></div>'
   +'<input type="file" id="lvFile" accept="image/*,video/*" multiple hidden>';
  const ta=$('#lvIn',root);ta.addEventListener('input',()=>{grow(ta);validate()});ta.addEventListener('focus',()=>{if(S.kind!=='text'||ta.value)openTools(true)});
  $('#lvFile',root).addEventListener('change',e=>{addFiles([...e.target.files]);e.target.value=''});
  c.addEventListener('input',e=>{if(e.target.matches('.lv-f'))validate()})};
const openTools=on=>{const c=$('#lvComp',root);c.classList.toggle('open',on);$('[data-a="tools"]',c).setAttribute('aria-expanded',on)};
const setKind=k=>{S.kind=k;$$('.lv-kind',root).forEach(b=>{b.classList.toggle('on',b.dataset.kind===k);b.setAttribute('aria-selected',b.dataset.kind===k)});$('#lvForm',root).innerHTML=FORM[k]?FORM[k]():'';
  if(k==='founder'){const f=$('[data-f="from"]',root);if(f)f.value=store.get('lbName','')||''}
  $('#lvIn',root).placeholder=PLACE[k]||'Write a broadcast';renderThumbs();validate();haptic('sel');const on=$('.lv-kind.on',root);on&&on.scrollIntoView({inline:'nearest',block:'nearest',behavior:RM()?'auto':'smooth'})};
const fval=k=>{const e=$('[data-f="'+k+'"]',root);return e?e.value.trim():''};
const validate=()=>{const b=$('[data-a="publish"]',root);if(!b)return;const x=$('#lvIn',root).value.trim();let ok=false;
  switch(S.kind){case'text':case'founder':ok=!!x||S.media.length>0;break;case'media':ok=S.media.length>0;break;case'voice':ok=!!S.voice;break;case'link':ok=/^https:\/\/\S+\.\S+/.test(fval('url'));break;
   case'poll':ok=!!x&&$$('[data-opt]',root).filter(i=>i.value.trim()).length>=2;break;case'challenge':ok=!!fval('title')&&+fval('target')>0;break;case'feature':ok=!!fval('title');break;
   case'skin':ok=!!fval('skin');break;case'countdown':ok=!!fval('title')&&!!fval('at')&&new Date(fval('at'))>new Date();break;case'milestone':ok=!!fval('value');break}
  b.disabled=!ok||S.publishing};
const addFiles=async files=>{for(const f of files.slice(0,4-S.media.length)){if(f.size>20*1024*1024){toast('Files must be under 20 MB');continue}
  const type=f.type.startsWith('video')?'video':'image';const it={type,blob:f,url:URL.createObjectURL(f)};
  if(type==='image'){try{const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=it.url});it.w=im.naturalWidth;it.h=im.naturalHeight;
    const max=1600;if(Math.max(it.w,it.h)>max||f.size>1.5e6){const s=max/Math.max(it.w,it.h,max);const cv=document.createElement('canvas');cv.width=Math.round(it.w*Math.min(1,s));cv.height=Math.round(it.h*Math.min(1,s));cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
      it.blob=await new Promise(r=>cv.toBlob(r,'image/jpeg',.86));it.w=cv.width;it.h=cv.height}}catch(_){}}
  S.media.push(it)}renderThumbs();validate()};
const renderThumbs=()=>{const t=$('#lvThumbs',root);if(!t)return;t.innerHTML=S.media.map((m,i)=>'<div>'+(m.type==='video'?'<video src="'+m.url+'" muted playsinline></video>':'<img src="'+m.url+'" alt="">')+'<button data-a="unmedia" data-i="'+i+'" aria-label="Remove">×</button></div>').join('')+(S.media.length<4?'<button class="lv-add" data-a="pick" aria-label="Add photo or video">'+IC.plus+'</button>':'')};
/* voice recording with a live waveform; peaks are stored so playback draws the real shape */
let rec=null;
const toggleRec=async()=>{const btn=$('[data-a="rec"]',root);if(rec){rec.stop();return}
  if(!navigator.mediaDevices||!window.MediaRecorder){toast('Voice recording isn’t available here');return}
  try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});const mime=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(m=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(m))||'';
    const mr=new MediaRecorder(stream,mime?{mimeType:mime}:{});const chunks=[];const peaks=[];const ac=new (window.AudioContext||window.webkitAudioContext)();const src=ac.createMediaStreamSource(stream);const an=ac.createAnalyser();an.fftSize=512;src.connect(an);
    const buf=new Uint8Array(an.fftSize);const t0=Date.now();const W=$$('#lvRecW i',root);let raf=0;
    const draw=()=>{an.getByteTimeDomainData(buf);let m=0;for(const v of buf)m=Math.max(m,Math.abs(v-128));const p=Math.min(1,m/90);peaks.push(p);
      const recent=peaks.slice(-W.length);W.forEach((b,i)=>b.style.height=Math.round(12+88*(recent[i]||0))+'%');$('#lvRecT',root).textContent=dur((Date.now()-t0)/1000);
      if(Date.now()-t0>180000)mr.stop();raf=requestAnimationFrame(draw)};
    mr.ondataavailable=e=>e.data.size&&chunks.push(e.data);
    mr.onstop=()=>{cancelAnimationFrame(raf);stream.getTracks().forEach(t=>t.stop());ac.close();rec=null;btn.classList.remove('on');btn.innerHTML=IC.mic.replace('<svg','<svg style="fill:none;stroke:#fff;stroke-width:2"');
      const blob=new Blob(chunks,{type:mr.mimeType||'audio/mp4'});const n=40,P=[];for(let i=0;i<n;i++){const a=peaks.slice(Math.floor(i*peaks.length/n),Math.floor((i+1)*peaks.length/n));P.push(+(a.length?Math.max(...a):0).toFixed(2))}
      S.voice={blob,peaks:P,dur:(Date.now()-t0)/1000,ext:/webm/.test(blob.type)?'webm':'m4a'};$('#lvRecW',root).innerHTML=waveHTML(P,32);validate();haptic('light')};
    mr.start(250);rec=mr;btn.classList.add('on');btn.innerHTML=IC.stop.replace('<svg','<svg style="fill:#fff"');haptic('med');draw()}
  catch(_){toast('Allow microphone access to record')}};
const publish=async()=>{if(S.publishing)return;const ta=$('#lvIn',root),x=ta.value.trim(),err=$('#lvErr',root);err.hidden=true;S.publishing=true;validate();
  const btn=$('[data-a="publish"]',root);btn.innerHTML='<svg viewBox="0 0 24 24" style="animation:lvSpin 1s linear infinite"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="30 60"/></svg>';
  try{const k=S.kind;const post={kind:k,body:x||null,meta:{},media:[],pinned:S.pin};
    const when=S.schedule&&$('#lvWhen',root).value;if(when){const d=new Date(when);if(d>new Date(Date.now()+60000))post.publish_at=d.toISOString()}
    for(const m of S.media){const up=await S.be.upload(m.blob,m.type==='video'?((m.blob.type.split('/')[1]||'mp4').replace('quicktime','mov')):'jpg');post.media.push({type:m.type,path:up.path,url:up.url,w:m.w||null,h:m.h||null})}
    if(k==='voice'&&S.voice){const up=await S.be.upload(S.voice.blob,S.voice.ext);post.media.push({type:'audio',path:up.path,url:up.url,dur:Math.round(S.voice.dur),peaks:S.voice.peaks})}
    if(k==='media'&&!post.media.length)throw new Error('Add a photo or video');
    if(k==='link'){post.meta.url=fval('url');if(fval('label'))post.meta.label=fval('label')}
    if(k==='poll'){post.meta.options=$$('[data-opt]',root).map(i=>i.value.trim()).filter(Boolean).slice(0,6);const h=+fval('closes');if(h)post.meta.closes=new Date(Date.now()+h*3600e3).toISOString()}
    if(k==='challenge'){post.title=fval('title');post.meta.metric=fval('metric');post.meta.target=Math.max(1,+fval('target')|0);if(fval('ends'))post.meta.ends=new Date(fval('ends')).toISOString()}
    if(k==='feature'){post.title=fval('title');if(fval('tab'))post.meta.tab=fval('tab');if(fval('cta'))post.meta.cta=fval('cta')}
    if(k==='skin'){post.meta.skin=fval('skin');const sk=(D().skins?D().skins():[]).find(s=>s.id===post.meta.skin);if(sk)post.meta.name=sk.name;if(fval('title'))post.title=fval('title');if(fval('when'))post.meta.when=fval('when')}
    if(k==='countdown'){post.title=fval('title');post.meta.at=new Date(fval('at')).toISOString()}
    if(k==='founder'){post.meta.from=fval('from')||'The founders';if(fval('role'))post.meta.role=fval('role')}
    if(k==='milestone'){post.meta.value=fval('value');if(fval('label'))post.meta.label=fval('label')}
    if(k==='text'&&post.media.length)post.kind='media';
    const p=await S.be.publish(post);S.posts.set(p.id,p);S.mine.set(p.id,new Set());
    ta.value='';grow(ta);S.media=[];S.voice=null;S.pin=false;S.schedule='';$$('.lv-tog',root).forEach(t=>{t.classList.remove('on');t.setAttribute('aria-pressed','false')});$('#lvSched',root).hidden=true;
    setKind('text');openTools(false);ta.blur();haptic('heavy');renderList({bottom:true});entry();toast(isFuture(p)?'Scheduled':'Published')}
  catch(e){err.textContent=/Only the DIALED team/.test(e.message)?'Only DIALED admins can publish here.':e.message||'Couldn’t publish. Try again.';err.hidden=false;openTools(true);haptic('heavy')}
  S.publishing=false;btn.innerHTML=IC.send;validate()};

/* ---------------------------------------------------------------- open / close */
let lastFocus=null;
const open=async()=>{build();syncGlow();if(S.open)return;lastFocus=document.activeElement;S.open=true;S.animIn=true;root.hidden=false;document.documentElement.classList.add('lvon');
  requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.add('on')));haptic('light');try{D().play&&D().play('up')}catch(_){}
  try{window.__livePrompt&&window.__livePrompt()}catch(_){}
  renderAll({bottom:true});setTimeout(()=>{S.animIn=false},700);
  if(!S.ready||S.failed)await load();else{renderList({bottom:true});S.be&&S.be.feed().then(F=>applyFeed(F,true)).then(()=>renderList({quiet:true})).catch(()=>{})}
  markSeen();ping()};
const close=()=>{if(!root||!S.open)return;closeSheet(true);closeThread();if(audio){audio.pause();resetVoice(audEl)}S.open=false;root.classList.remove('on');document.documentElement.classList.remove('lvon');
  setTimeout(()=>{if(!S.open)root.hidden=true},RM()?0:360);markSeen();try{lastFocus&&lastFocus.focus({preventScroll:true})}catch(_){}};

/* ---------------------------------------------------------------- events */
const wire=()=>{
  root.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;const act=a.dataset.a;const art=a.closest('[data-id]');const p=art&&S.posts.get(art.dataset.id);const rEl=a.closest('[data-rid]');const r=rEl&&S.th.replies.find(x=>x.id===rEl.dataset.rid);
    switch(act){
     case'close':return close();case'notif':return notifSheet();case'info':return infoSheet();case'retry':S.failed=false;S.ready=false;renderList();return load();
     case'rx':return react(a.dataset.t,a.dataset.k,a.dataset.e);case'rxpick':return rxPicker(a.dataset.t,a.dataset.k);
     case'thread':return p&&openThread(p.id);case'thback':return closeThread();
     case'vote':return p&&a.getAttribute('aria-disabled')!=='true'&&vote(p,+a.dataset.o);case'join':return p&&join(p,true);case'leave':return p&&join(p,false);
     case'tab':close();setTimeout(()=>{try{D().goTab(a.dataset.tab)}catch(_){}},200);return;
     case'play':return playVoice(a.closest('.lv-voice'));case'pmore':return p&&postMenu(p);
     case'more':return loadMore();case'tonew':$('#lvNew',root).hidden=true;listEl.scrollTo({top:listEl.scrollHeight,behavior:RM()?'auto':'smooth'});return;
     case'topin':{const el=listEl.querySelector('[data-key="'+a.dataset.id+'"]');if(el){el.scrollIntoView({block:'start',behavior:RM()?'auto':'smooth'});el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}return}
     case'first':openTools(true);$('#lvIn',root).focus();return;
     case'tools':openTools(!$('#lvComp',root).classList.contains('open'));haptic('sel');return;
     case'publish':return publish();case'pick':return $('#lvFile',root).click();case'tmedia':if(!$('#lvThumbs',root))setKind(S.kind==='feature'?'feature':'media');$('#lvFile',root).click();return;
     case'unmedia':{const m=S.media.splice(+a.dataset.i,1)[0];if(m)URL.revokeObjectURL(m.url);renderThumbs();validate();return}
     case'addopt':{const box=$('#lvOpts',root);const n=$$('[data-opt]',box).length;if(n>=6)return;box.insertAdjacentHTML('beforeend','<input class="lv-f" data-opt maxlength="80" placeholder="Option '+(n+1)+'" style="margin-bottom:8px">');box.lastChild.focus();return}
     case'rec':return toggleRec();
     case'tpin':S.pin=!S.pin;a.classList.toggle('on',S.pin);a.setAttribute('aria-pressed',S.pin);haptic('sel');return;
     case'tsched':{S.schedule=!S.schedule;a.classList.toggle('on',!!S.schedule);a.setAttribute('aria-pressed',!!S.schedule);const sc=$('#lvSched',root);sc.hidden=!S.schedule;
       if(S.schedule){const d=new Date(Date.now()+3600e3);d.setMinutes(0,0,0);const w=$('#lvWhen',root);w.value=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);w.min=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16)}return}
     case'tsend':return sendReply();case'rtox':S.th.parent=null;renderTC();return;
     case'rreply':if(r){S.th.parent=r.id;renderTC();const i=$('#lvTin',root);i&&i.focus()}return;
     case'rmore':return r&&replyMenu(r);
    }});
  root.addEventListener('click',e=>{const k=e.target.closest('[data-kind]');if(k)setKind(k.dataset.kind)});
  /* long-press a reply for the menu */
  let lpT=0;root.addEventListener('touchstart',e=>{const rEl=e.target.closest('.lv-r');if(!rEl||e.target.closest('button,a'))return;lpT=setTimeout(()=>{const r=S.th.replies.find(x=>x.id===rEl.dataset.rid);if(r){haptic('med');replyMenu(r)}},480)},{passive:true});
  ['touchend','touchmove','touchcancel'].forEach(ev=>root.addEventListener(ev,()=>clearTimeout(lpT),{passive:true}));
  /* swipe right from the edge closes the thread */
  let sx=null,sy=0;root.addEventListener('touchstart',e=>{const th=$('#lvTh',root);if(!th||th.hidden)return;const t=e.touches[0];if(t.clientX<28){sx=t.clientX;sy=t.clientY}},{passive:true});
  root.addEventListener('touchmove',e=>{if(sx==null)return;const t=e.touches[0],dx=t.clientX-sx;if(Math.abs(t.clientY-sy)>Math.abs(dx)){sx=null;return}const th=$('#lvTh',root);th.style.transition='none';th.style.transform='translate3d('+Math.max(0,dx)+'px,0,0)'},{passive:true});
  root.addEventListener('touchend',e=>{if(sx==null)return;const th=$('#lvTh',root);const dx=(e.changedTouches[0].clientX-sx);th.style.transition='';th.style.transform='';sx=null;if(dx>90)closeThread()},{passive:true});
  /* feed scroll: pinned bar, new pill, infinite load */
  $('#lvList',root).addEventListener('scroll',()=>{if(nearBottom())$('#lvNew',root).hidden=true;renderPin();if(listEl.scrollTop<60&&S.hasMore&&!S.loadingMore)loadMore()},{passive:true});
  /* keyboard: keep composers above it */
  const vv=window.visualViewport;if(vv){const f=()=>{const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);root.style.setProperty('--kb',kb>60?kb+'px':'0px')};vv.addEventListener('resize',f);vv.addEventListener('scroll',f)}
  document.addEventListener('keydown',e=>{if(!S.open)return;if(e.key==='Escape'){if(sheetClose)closeSheet();else if(S.thread)closeThread();else close()}});
};
const loadMore=async()=>{if(!S.be||S.loadingMore||!S.hasMore)return;S.loadingMore=true;const L=sorted();const first=L[0];
  try{const F=await S.be.feed(first&&first.publish_at);await applyFeed(F,false);S.hasMore=F.posts.length>=30;renderList({quiet:true})}catch(_){}S.loadingMore=false};

/* ---------------------------------------------------------------- start */
/* what the Compete tab shows in its DIALED Live strip */
const summary=()=>{const L=sorted().filter(p=>!isFuture(p));const seen=store.get('lvSeen',0);const last=L[L.length-1];
  return{ready:!!S.be,unread:L.filter(p=>new Date(p.publish_at).getTime()>seen).length,
    preview:last?(last.title||last.body||(last.meta&&(last.meta.name||last.meta.label||last.meta.goal))||KINDS[last.kind].eye||'New update').replace(/\s+/g,' ').trim().slice(0,90):'',at:last?last.publish_at:null}};
window.DLive={open,close,entry,summary,syncGlow,RX,STD,refresh:()=>S.open?load():null,get state(){return S},_rxSvg:rxSvg};
const boot=()=>{syncGlow();S.be=pickBE();if(S.be){load().catch(()=>{});startPing()}else entry()};
if(document.readyState==='complete')setTimeout(boot,400);else window.addEventListener('load',()=>setTimeout(boot,400));
})();

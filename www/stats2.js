/* =====================================================================
   Stats v2 — Overview, Body, Training and Nutrition.
   Every number here is read from what the user actually logged: weigh-ins
   (cut_log), meals (cut_m_<day>), daily goals (cut_d_<day>), workout sets
   (cut_w_<day><workout>), lift history (cut_wh), records (cut_prs, cut_prlog,
   cut_prhist), runs (dialed.activities) and measurements (cut_meas).
   The app's own rules (XP, streaks, milestones, goals) come from
   window.DialedStats in index.html so the two never disagree.
   Missing days are shown as missing, never as zero.
   ===================================================================== */
(()=>{
'use strict';
const D=()=>window.DialedStats||null;
const A=()=>window.DialedApp||{};
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(_){return false}};
const store={get(k,d){try{const v=localStorage.getItem('cut_'+k);return v==null?d:JSON.parse(v)}catch(_){return d}},set(k,v){try{localStorage.setItem('cut_'+k,JSON.stringify(v))}catch(_){}}};
const toast=t=>{try{A().toast(t)}catch(_){}};
const haptic=k=>{try{const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;if(H&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()){if(k==='sel')return H.selectionChanged?H.selectionChanged():H.impact({style:'LIGHT'});if(k==='ok')return H.notification&&H.notification({type:'SUCCESS'});return H.impact({style:k==='heavy'?'HEAVY':k==='med'?'MEDIUM':'LIGHT'})}}catch(_){}
  try{if(k==='sel')return;A().buzz(k==='heavy'?[14,30,22]:k==='ok'?[12,40,18]:k==='med'?14:8)}catch(_){}};
const play=k=>{try{A().play&&A().play(k)}catch(_){}};

/* ---------------------------------------------------------------- dates */
const DAY=864e5;
const T=()=>{try{return D().today()}catch(_){const x=new Date();return new Date(x-x.getTimezoneOffset()*6e4).toISOString().slice(0,10)}};
const ms=k=>new Date(k+'T12:00:00').getTime();
const key=t=>{const x=new Date(t);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const add=(k,n)=>{const x=new Date(k+'T12:00:00');x.setDate(x.getDate()+n);return key(x)};
const span=(a,b)=>{const o=[];for(let k=a;k<=b;k=add(k,1))o.push(k);return o};
const monday=k=>{const x=new Date(k+'T12:00:00');return add(k,-((x.getDay()+6)%7))};
const DOWS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const dowOf=k=>DOWS[new Date(k+'T12:00:00').getDay()];
const _dfC=new Map(),_nfC=new Map();
const fd=(k,o)=>{o=o||{month:'short',day:'numeric'};const key=JSON.stringify(o);let f=_dfC.get(key);if(!f){f=new Intl.DateTimeFormat(undefined,o);_dfC.set(key,f)}return f.format(new Date(k+'T12:00:00'))};
const isoWeek=k=>{const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+3-((d.getDay()+6)%7));const w1=new Date(d.getFullYear(),0,4);return 1+Math.round(((d-w1)/DAY-3+((w1.getDay()+6)%7))/7)};

/* ---------------------------------------------------------------- format */
const fmt=(n,dp=0)=>{let f=_nfC.get(dp);if(!f){f=new Intl.NumberFormat(undefined,{minimumFractionDigits:dp,maximumFractionDigits:dp});_nfC.set(dp,f)}return f.format(+n)};
const fmtK=n=>{n=+n||0;return n>=1e6?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n>=1e4?(n/1e3).toFixed(n>=1e5?0:1).replace(/\.0$/,'')+'k':Math.round(n).toLocaleString()};
const fmtDur=m=>{const mins=Math.round((+m||0)/6e4);if(mins<60)return mins+'m';const h=Math.floor(mins/60),r=mins%60;return h+'h'+(r?' '+String(r).padStart(2,'0')+'m':'')};
const fmtPace=(msPer)=>{if(!isFinite(msPer)||msPer<=0)return'–';const s=Math.round(msPer/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const pct=(a,b)=>b?Math.round((a-b)/Math.abs(b)*100):null;

/* ---------------------------------------------------------------- icons */
const I={
 x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 chev:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
 plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
 search:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
 share:'<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>',
 flame:'<svg viewBox="0 0 24 24"><path d="M12 2.5c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.2 1-3.8 2.2-4.8 0 2 1 3.2 2.1 3.2 0-3.2-1.1-6 1.2-9.4z"/></svg>',
 bolt:'<svg viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
 db:'<svg viewBox="0 0 24 24"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>',
 route:'<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/></svg>',
 clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
 trophy:'<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/></svg>',
 cal:'<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
 star:'<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
 fork:'<svg viewBox="0 0 24 24"><path d="M7 3.5v7a2.5 2.5 0 0 0 5 0v-7M9.5 3.5v17M16.5 20.5V3.5c-2 1-3 3.5-3 6.5 0 2 1 3 3 3"/></svg>',
 scale:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0L12 12.5z"/></svg>',
 ruler:'<svg viewBox="0 0 24 24"><path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7.5 11.5l2 2M10.5 8.5l2 2M13.5 5.5l2 2"/></svg>',
 lock:'<svg viewBox="0 0 24 24"><rect x="5.5" y="10.5" width="13" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
 up:'<svg viewBox="0 0 10 10"><path d="M5 1.5L9 7.5H1z"/></svg>',
 down:'<svg viewBox="0 0 10 10"><path d="M5 8.5L1 2.5h8z"/></svg>',
 shoe:'<svg viewBox="0 0 24 24"><path d="M3 15.5c0-3 1-6.5 2-8.5l3 1.5c.8 2 2.5 3 4.5 3.3l5.5.9A3 3 0 0 1 21 15.6V17H3z"/><path d="M3 17h18"/></svg>',
 grid:'<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>'
};

/* ---------------------------------------------------------------- skin
   The equipped skin's metal drives lines, glows, indicators, borders and badges.
   --g (r,g,b) is the light; --s1..--s5 run from highlight to shadow.        */
const MONO_D=['#FFFFFF','#E9EBEF','#B9BDC6','#7E838D','#4A4E57'],MONO_L=['#4A4D55','#2A2C33','#0B0C0E','#2A2C33','#6B6E76'];
/* computed-style reads force a full style pass, so the result is kept until the theme, skin or colour mode changes */
let tokCache=null;try{const inv=()=>{tokCache=null};new MutationObserver(inv).observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme','data-skin']});new MutationObserver(inv).observe(document.head,{childList:true,subtree:true,characterData:true})}catch(_){}
const skinTok=()=>{if(tokCache&&tokCache.id===((D()&&D().skinId&&D().skinId())||''))return tokCache.t;const t=skinTok0();tokCache={t,id:(D()&&D().skinId&&D().skinId())||''};return t};
const skinTok0=()=>{const h=document.documentElement,light=h.dataset.theme==='light';let st=null,name='DIALED';
  try{const id=D()&&D().skinId();if(id){const k=D().skins().find(x=>x.id===id);if(k){name=k.name;const m=k.m;st=[m[0],m[1],m[2],m[3],m[4]||m[3]]}}}catch(_){}
  if(!st){const cs=getComputedStyle(h),g1a=cs.getPropertyValue('--g1a').trim(),g1b=cs.getPropertyValue('--g1b').trim(),g2b=cs.getPropertyValue('--g2b').trim();
    if(!h.classList.contains('mono')&&g1b){st=[g1a||g1b,g1b,g1b,g2b||g1b,g2b||g1b];name='Color'}}
  if(!st)st=light?MONO_L:MONO_D;
  /* a line has to read on the surface: on light, use the darker half of the metal */
  const line=light?(name==='DIALED'?'#0B0C0E':st[3]):(name==='DIALED'?'#FFFFFF':st[1]),line2=light?(name==='DIALED'?'#4A4D55':st[2]):(name==='DIALED'?'#B9BDC6':st[2]);
  return{name,st,line,line2,light}};
let lastTok='';
const applySkin=()=>{const t=skinTok(),sig=JSON.stringify(t);if(sig===lastTok)return false;lastTok=sig;
  [root,...$$('.sxs,.sxo')].filter(Boolean).forEach(el=>setTok(el,t));return true};
const setTok=(el,t)=>{t=t||skinTok();t.st.forEach((c,i)=>el.style.setProperty('--s'+(i+1),c));el.style.setProperty('--ln',t.line);el.style.setProperty('--ln2',t.line2);el.dataset.skin=t.name};

/* ---------------------------------------------------------------- data */
const sum=a=>a.reduce((x,y)=>x+y,0);
const meals=k=>{const a=store.get('m_'+k,null);if(!Array.isArray(a))return null;const M=a.filter(m=>m&&m.status!=='analyzing'&&m.status!=='error');return M.length?M:null};
const dayFood=k=>{const M=meals(k);if(!M)return null;return{cal:sum(M.map(m=>+m.cal||0)),p:sum(M.map(m=>+m.p||0)),c:sum(M.map(m=>+m.c||0)),f:sum(M.map(m=>+m.f||0)),n:M.length}};
const weights=()=>(store.get('log',[])||[]).filter(x=>x&&x.d&&+x.w>0).map(x=>({d:x.d,w:+x.w})).sort((a,b)=>a.d<b.d?-1:1);
const avg7=(L,k)=>{const a=add(k,-6),r=L.filter(x=>x.d>=a&&x.d<=k);return r.length?sum(r.map(x=>x.w))/r.length:null};
let _cache=null,_sig='';
const sigNow=()=>{let n=0,len=0;try{n=localStorage.length;const ks=['cut_log','cut_wh','cut_prs','cut_prlog','cut_prhist','cut_meas','cut_ms','dialed.activities','cut_m_'+T(),'cut_d_'+T(),'cut_skin','cut_goal'];ks.forEach(k=>{len+=(localStorage.getItem(k)||'').length})}catch(_){}return n+'|'+len+'|'+T()};
const data=()=>{const s=sigNow();if(_cache&&s===_sig)return _cache;_sig=s;
  const d=D(),today=T(),wo=d?d.woDays():{},R=d?d.reps():{},WH=store.get('wh',{})||{};
  const vol={},logged=new Set();/* sets logged in Focus Mode carry real reps and weight; use those first */
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!k.startsWith('cut_wl_'))continue;const d=k.slice(7,17);let o={};try{o=JSON.parse(localStorage.getItem(k)||'{}')||{}}catch(_){}Object.values(o).forEach(v=>{if(!v||!v.n)return;logged.add(v.n+'|'+d);const r=v.r!=null?+v.r:(R[v.n]||8),w=+v.w||0;if(r*w>0)vol[d]=(vol[d]||0)+r*w})}}catch(_){}
  for(const[n,L]of Object.entries(WH))(L||[]).forEach(x=>{if(logged.has(n+'|'+x.d))return;const v=(+x.w||0)*(+x.c||0)*(R[n]||8);if(v>0)vol[x.d]=(vol[x.d]||0)+v});
  const acts=(d?d.acts():[]).filter(a=>a&&a.start).map(a=>({...a,day:key(a.start),km:(+a.dist||0)/1000,mov:+a.moving||+a.elapsed||0}));
  const run={};acts.forEach(a=>{(run[a.day]=run[a.day]||[]).push(a)});
  const unit=(()=>{const last=acts.slice().sort((a,b)=>b.start-a.start)[0];const fromAct=last&&(()=>{try{const r=JSON.parse(localStorage.getItem('dl_act_'+last.id)||'null');return r&&r.unit}catch(_){return null}})();
    const u=store.get('runUnit',null)||fromAct;if(u==='mi'||u==='km')return u;try{return /US|LR|MM/.test((Intl.DateTimeFormat().resolvedOptions().locale||'').split('-')[1]||'')?'mi':'km'}catch(_){return'km'}})();
  const plan=d?d.plan():{W:{},sched:[]};const schedDows=new Set((plan.sched||[]).map(x=>x.dow).filter(Boolean));
  const prlog=store.get('prlog',[])||[],prs=store.get('prs',{})||{},prhist=store.get('prhist',[])||[];
  const L0=weights(),ks=[...Object.keys(wo),...Object.keys(run),L0[0]&&L0[0].d].filter(Boolean).sort();const fo=store.get('firstOpen',null),start=[fo,plan.created,ks[0]].filter(x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)).sort()[0]||today;
  _cache={today,wo,vol,acts,run,unit,plan,schedDows,prlog,prs,prhist,WH,R,L:L0,start};return _cache};
const distU=(km,u)=>u==='mi'?km/1.609344:km;

/* one day, everything that happened */
const dayInfo=(k)=>{const X=data(),d=D();const wo=X.wo[k]||[],f=dayFood(k),r=X.run[k]||[],w=X.L.find(x=>x.d===k);
  const n=d?d.dcount(k):0,cap=d?d.cap(k):5,ok=d?d.goalOK(k):false,planned=X.schedDows.has(dowOf(k));
  const done=wo.filter(x=>x.done).length,sets=sum(wo.map(x=>x.sets)),any=n>0||sets>0||!!f||r.length>0||!!w;
  const state=k>X.today?'fut':ok?'full':any?'part':k<X.start?'pre':(X.schedDows.size&&!planned)?'rest':'none';
  return{k,wo,f,r,w,n,cap,ok,planned,done,sets,any,state,vol:X.vol[k]||0,prs:X.prlog.filter(x=>x.d===k)}};

/* the eight overview metrics over any set of days */
const metrics=(days)=>{const X=data(),d=D(),S=new Set(days);let woDone=0,planned=0,timeMs=0,km=0,goalDays=0,active=0,sets=0;
  days.forEach(k=>{const wo=X.wo[k]||[];woDone+=wo.filter(x=>x.done).length;sets+=sum(wo.map(x=>x.sets));timeMs+=sum(wo.map(x=>x.ms||0));
    (X.run[k]||[]).forEach(a=>{km+=a.km;timeMs+=a.mov||0});if(X.schedDows.has(dowOf(k)))planned++;if(d&&d.goalOK(k))goalDays++;
    if(wo.length||(X.run[k]||[]).length||(d&&d.dcount(k)>0)||meals(k))active++});
  const vol=sum(days.map(k=>X.vol[k]||0)),prs=X.prlog.filter(x=>S.has(x.d)).length,xp=d?d.xpFor(S):0;
  return{woDone,planned,timeMs,km,dist:distU(km,X.unit),vol,prs,xp,goalDays,active,sets,n:days.length}};

/* ---------------------------------------------------------------- state */
const S={tab:store.get('sx2tab','ov'),cmp:store.get('sx2cmp','prev'),more:false,
  rng:Object.assign({body:'M',train:'M',nut:'W'},store.get('sx2rng',{})),met:Object.assign({train:'vol',nut:'cal'},store.get('sx2met',{})),
  fresh:true};
if(!['ov','body','train','nut'].includes(S.tab))S.tab='ov';
const saveS=()=>{store.set('sx2tab',S.tab);store.set('sx2cmp',S.cmp);store.set('sx2rng',S.rng);store.set('sx2met',S.met)};
const RANGES={W:7,M:30,'3M':91,Y:365,ALL:0};
const rangeDays=(r,firstKey)=>{const t=T();if(r==='ALL'){const a=firstKey&&firstKey<t?firstKey:add(t,-29);return span(a,t)}return span(add(t,-(RANGES[r]-1)),t)};
let root=null;

/* ---------------------------------------------------------------- charts
   chart(host,cfg)
   line: cfg.line=[{t,v}] (the trend), cfg.dots=[{t,v}] (actual entries), cfg.goal={v,l}
   bar:  cfg.bars=[{t,v|null,l}] (null = nothing logged that day, drawn hollow), cfg.ref={v,l}, cfg.line optional overlay
   Values never get invented: a gap stays a gap.                                   */
const nice=(lo,hi,n)=>{const sp=hi-lo||1;let st=Math.pow(10,Math.floor(Math.log10(sp/n)));const e=sp/n/st;st*=e>=5?10:e>=2?5:e>=1?2:1;const a=Math.floor(lo/st)*st,b=Math.ceil(hi/st)*st,t=[];for(let v=a;v<=b+st/2;v+=st)t.push(+v.toFixed(6));return t};
const smooth=P=>{const n=P.length;if(!n)return'';if(n===1)return`M${P[0].x} ${P[0].y}`;if(n===2)return`M${P[0].x.toFixed(1)} ${P[0].y.toFixed(1)}L${P[1].x.toFixed(1)} ${P[1].y.toFixed(1)}`;
  const dx=[],dy=[],m=[],t=[];for(let i=0;i<n-1;i++){dx[i]=P[i+1].x-P[i].x||1e-6;dy[i]=P[i+1].y-P[i].y;m[i]=dy[i]/dx[i]}
  t[0]=m[0];t[n-1]=m[n-2];for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:(m[i-1]+m[i])/2;
  for(let i=0;i<n-1;i++){if(m[i]===0){t[i]=0;t[i+1]=0;continue}const a=t[i]/m[i],b=t[i+1]/m[i],s=a*a+b*b;if(s>9){const k=3/Math.sqrt(s);t[i]=k*a*m[i];t[i+1]=k*b*m[i]}}
  let d=`M${P[0].x.toFixed(1)} ${P[0].y.toFixed(1)}`;for(let i=0;i<n-1;i++){const h=dx[i]/3;d+=`C${(P[i].x+h).toFixed(1)} ${(P[i].y+t[i]*h).toFixed(1)} ${(P[i+1].x-h).toFixed(1)} ${(P[i+1].y-t[i+1]*h).toFixed(1)} ${P[i+1].x.toFixed(1)} ${P[i+1].y.toFixed(1)}`}return d};
const ease=t=>1-Math.pow(1-t,3);
let gid=0;
const chart=(host,cfg)=>{if(!host)return;const W=Math.max(260,Math.round(host.clientWidth||host.getBoundingClientRect().width||330)),H=cfg.h||196,pl=2,pr=cfg.noAxis?2:38,pt=18,pb=24,iw=W-pl-pr,ih=H-pt-pb,id='sxc'+(++gid);
  const line=(cfg.line||[]).filter(p=>p.v!=null&&isFinite(p.v)),dots=(cfg.dots||[]).filter(p=>p.v!=null&&isFinite(p.v)),bars=cfg.bars||[];
  const has=cfg.kind==='bar'?bars.some(b=>b.v!=null&&b.v>0):(line.length+dots.length)>=(cfg.min||2);
  if(!has){const e=cfg.empty||{};host.innerHTML=`<div class="s2-empty" style="--h:${H}px"><span class="s2-ei">${e.ic||I.bolt}</span><b>${esc(e.t||'Nothing logged yet')}</b><p>${esc(e.b||'')}</p>${e.cta?`<button class="s2-chip on" data-a="${esc(e.act||'')}">${esc(e.cta)}</button>`:''}</div>`;host._prev=null;return}
  const x0=cfg.x0,x1=Math.max(cfg.x1,cfg.x0+DAY);
  let lo,hi;if(cfg.kind==='bar'){const vs=bars.map(b=>b.v||0).concat(line.map(p=>p.v));hi=Math.max(...vs,cfg.ref?cfg.ref.v:0,cfg.goal?cfg.goal.v:0)*1.14||1;lo=0}
  else{const vs=line.map(p=>p.v).concat(dots.map(p=>p.v));lo=Math.min(...vs);hi=Math.max(...vs);const sp0=hi-lo;
    if(cfg.goal&&cfg.goal.v>=lo-Math.max(4,sp0*1.2)&&cfg.goal.v<=hi+Math.max(4,sp0*1.2)){lo=Math.min(lo,cfg.goal.v);hi=Math.max(hi,cfg.goal.v)}
    const pad=Math.max(cfg.minPad||.6,(hi-lo)*.14);lo-=pad;hi+=pad}
  let ticks=nice(lo,hi,3);if(cfg.kind==='bar'){hi=Math.max(hi,ticks[ticks.length-1])}ticks=ticks.filter(v=>v>=lo-1e-9&&v<=hi+1e-9);
  const Y=v=>pt+ih-(v-lo)/((hi-lo)||1)*ih,X=t=>pl+(t-x0)/(x1-x0)*iw;
  let g='';ticks.forEach(v=>{const y=Y(v).toFixed(1);g+=`<line class="gl" x1="${pl}" x2="${pl+iw}" y1="${y}" y2="${y}"/>`;if(!cfg.noAxis)g+=`<text class="yl" x="${W-2}" y="${(+y+4).toFixed(1)}" text-anchor="end">${cfg.yfmt?cfg.yfmt(v):fmtK(v)}</text>`});
  let refs='';const refLine=(o,cls)=>{if(!o||!(o.v>=lo&&o.v<=hi))return;const y=Y(o.v).toFixed(1);refs+=`<line class="${cls}" x1="${pl}" x2="${pl+iw}" y1="${y}" y2="${y}"/><text class="${cls}t" x="${pl+2}" y="${(+y-6).toFixed(1)}">${esc(o.l)}</text>`};
  refLine(cfg.goal,'goal');refLine(cfg.ref,'ref');if(cfg.goal&&cfg.kind!=='bar'&&!(cfg.goal.v>=lo&&cfg.goal.v<=hi)){const below=cfg.goal.v<lo;refs+=`<text class="goalt" x="${pl+2}" y="${below?pt+ih-6:pt+4}">${esc(cfg.goal.l)} ${below?'↓':'↑'}</text>`}
  /* x labels */
  let xl='';const xt=cfg.xticks||(()=>{const n=W<330?3:4,o=[];for(let i=0;i<n;i++)o.push(x0+(x1-x0)*i/(n-1));return o})();
  xt.forEach((t,i)=>{const x=cfg.kind==='bar'&&cfg.slotX?cfg.slotX(t,pl,iw):X(t);xl+=`<text class="xl" x="${x.toFixed(1)}" y="${H-6}" text-anchor="${i===0?'start':i===xt.length-1?'end':'middle'}">${esc(cfg.xfmt?cfg.xfmt(t):fd(key(t)))}</text>`});
  /* geometry */
  const slotOf=t=>{const i=bars.findIndex(b=>b.t===t);return i<0?X(t):pl+(iw/bars.length)*(i+.5)};const LP=line.map(p=>({x:cfg.kind==='bar'?slotOf(p.t):X(p.t),y:Y(p.v),p})),DP=dots.map(p=>({x:X(p.t),y:Y(p.v),p}));
  const n=bars.length,slot=n?iw/n:0,bw=Math.max(2,Math.min(cfg.bw||22,slot*.62)),BP=bars.map((b,i)=>({x:pl+slot*i+slot/2,y:b.v!=null&&b.v>0?Y(b.v):pt+ih,b,i}));
  const base=pt+ih;
  const defs=`<defs><linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:var(--ln2)"/><stop offset="1" style="stop-color:var(--ln)"/></linearGradient>
   <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:rgb(var(--g));stop-opacity:.26"/><stop offset=".7" style="stop-color:rgb(var(--g));stop-opacity:.05"/><stop offset="1" style="stop-color:rgb(var(--g));stop-opacity:0"/></linearGradient>
   <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ln)"/><stop offset="1" style="stop-color:var(--ln2);stop-opacity:.55"/></linearGradient>
   <filter id="${id}f" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="${cfg.kind==='bar'?3:4.2}"/></filter></defs>`;
  const svg=`<svg class="s2-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(cfg.label||'')}">${defs}<g class="grid">${g}</g>${refs}
   ${cfg.kind==='bar'?`<g class="bars"></g>`:''}${line.length>1?`${cfg.kind==='bar'?'':`<path class="area" fill="url(#${id}a)"/>`}<path class="glow" stroke="rgb(var(--g))" filter="url(#${id}f)"/><path class="ln" stroke="url(#${id}l)"/>`:''}
   <g class="dots">${DP.map(q=>`<circle class="raw" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${cfg.dotR||2.6}"/>`).join('')}</g>
   ${LP.length&&cfg.kind!=='bar'?`<g class="end"><circle class="halo" r="9"/><circle class="pt" r="4.2"/></g>`:''}<g class="xls">${xl}</g><g class="hv"></g></svg>`;
  const sr=`<table class="s2-sr"><caption>${esc(cfg.label||'')}</caption><tbody>${(cfg.kind==='bar'?bars.filter(b=>b.v!=null).map(b=>[b.l||fd(key(b.t)),cfg.vfmt?cfg.vfmt(b.v):fmt(b.v)]):(dots.length?dots:line).map(p=>[fd(key(p.t)),cfg.vfmt?cfg.vfmt(p.v):fmt(p.v,1)])).map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>`;
  host.innerHTML=svg+`<div class="s2-tip" hidden></div>`+sr;
  const el=$('svg',host),pA=$('.area',el),pG=$('.glow',el),pL=$('.ln',el),gB=$('.bars',el),gE=$('.end',el);
  const drawLine=P=>{if(!pL||P.length<2)return;const d=smooth(P);pL.setAttribute('d',d);pG.setAttribute('d',d);if(pA)pA.setAttribute('d',d+`L${P[P.length-1].x.toFixed(1)} ${base}L${P[0].x.toFixed(1)} ${base}Z`)};
  const drawEnd=P=>{if(!gE||!P.length)return;const q=P[P.length-1];gE.setAttribute('transform',`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`)};
  const drawBars=hs=>{if(!gB)return;gB.innerHTML=BP.map((q,i)=>{const b=q.b;if(b.v==null)return cfg.showMissing?`<rect class="miss" data-i="${i}" x="${(q.x-bw/2).toFixed(1)}" y="${(base-6).toFixed(1)}" width="${bw.toFixed(1)}" height="6" rx="2"/>`:'';
    const h=hs[i];if(!(h>0.5))return`<rect class="zero" data-i="${i}" x="${(q.x-bw/2).toFixed(1)}" y="${(base-2).toFixed(1)}" width="${bw.toFixed(1)}" height="2" rx="1"/>`;
    const y=base-h,r=Math.min(4,bw/2,h),x=q.x-bw/2;const cls='br'+(b.hi?' hi':'')+(b.dim?' dim':'');
    return`<path class="${cls}" data-i="${i}" fill="url(#${id}b)" d="M${x.toFixed(1)} ${base}V${(y+r).toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${(x+r).toFixed(1)} ${y.toFixed(1)}H${(x+bw-r).toFixed(1)}Q${(x+bw).toFixed(1)} ${y.toFixed(1)} ${(x+bw).toFixed(1)} ${(y+r).toFixed(1)}V${base}Z"/>`}).join('')};
  const targetH=BP.map(q=>q.b.v!=null&&q.b.v>0?base-q.y:0);
  /* fluid transition from whatever was drawn before */
  const prev=host._prev;host._prev={kind:cfg.kind,LP:LP.map(q=>({x:q.x,y:q.y})),H:targetH.slice(),BPx:BP.map(q=>q.x),base,W};
  if(RM()||!prev||prev.W!==W){drawLine(LP);drawEnd(LP);drawBars(targetH);if(!prev&&!RM())host.classList.add('s2-draw')}
  else{const pY=x=>{const P=prev.LP;if(!P||!P.length)return base;if(x<=P[0].x)return P[0].y;if(x>=P[P.length-1].x)return P[P.length-1].y;for(let i=1;i<P.length;i++)if(x<=P[i].x){const a=P[i-1],b=P[i],t=(x-a.x)/((b.x-a.x)||1);return a.y+(b.y-a.y)*t}return base};
    const pH=x=>{if(prev.kind!=='bar'||!prev.BPx.length)return 0;let bi=0,bd=1e9;prev.BPx.forEach((px,i)=>{const d=Math.abs(px-x);if(d<bd){bd=d;bi=i}});return prev.H[bi]||0};
    const fromL=LP.map(q=>prev.kind==='line'?pY(q.x):base),fromH=BP.map(q=>pH(q.x));const t0=performance.now(),dur=420;
    const step=now=>{const k=ease(Math.min(1,(now-t0)/dur));const P=LP.map((q,i)=>({x:q.x,y:fromL[i]+(q.y-fromL[i])*k}));drawLine(P);drawEnd(P);drawBars(targetH.map((h,i)=>fromH[i]+(h-fromH[i])*k));if(k<1&&host.isConnected)requestAnimationFrame(step)};
    requestAnimationFrame(step);host.classList.add('s2-morph');setTimeout(()=>host.classList.remove('s2-morph'),460)}
  /* scrubbing */
  const tip=$('.s2-tip',host),hv=$('.hv',el),targets=cfg.kind==='bar'?BP.filter(q=>q.b.v!=null||cfg.tipMissing):(DP.length?DP:LP);let cur=-1,hideT=0;
  const show=e=>{const r=el.getBoundingClientRect(),x=(e.clientX-r.left)*(W/r.width);let bi=-1,bd=1e9;targets.forEach((q,i)=>{const d=Math.abs(q.x-x);if(d<bd){bd=d;bi=i}});if(bi<0)return;clearTimeout(hideT);
    if(bi!==cur){cur=bi;haptic('sel');const q=targets[bi];const yv=cfg.kind==='bar'?(q.b.v!=null&&q.b.v>0?q.y:base):q.y;
      hv.innerHTML=`<line class="xh" x1="${q.x.toFixed(1)}" x2="${q.x.toFixed(1)}" y1="${pt-6}" y2="${base}"/>${cfg.kind==='bar'?'':`<circle class="hd" cx="${q.x.toFixed(1)}" cy="${yv.toFixed(1)}" r="5.5"/>`}`;
      if(cfg.kind==='bar'){const idx=BP.indexOf(q);$$('.bars>*',el).forEach(b=>b.classList.toggle('off',+b.dataset.i!==idx))}
      tip.innerHTML=cfg.tip?cfg.tip(q.p||q.b,q):'';tip.hidden=false;const px=q.x/W*r.width;tip.style.setProperty('--x',Math.max(64,Math.min(r.width-64,px))+'px');tip.style.setProperty('--y',Math.max(0,yv/H*r.height-8)+'px')}};
  const hide=()=>{hideT=setTimeout(()=>{cur=-1;hv.innerHTML='';tip.hidden=true;$$('.bars>.off',el).forEach(b=>b.classList.remove('off'))},cfg.keep?2400:900)};
  el.addEventListener('pointerdown',show);el.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons||e.pressure>0)show(e)});el.addEventListener('pointerup',hide);el.addEventListener('pointercancel',hide);el.addEventListener('pointerleave',hide);
};
/* tiny glowing sparkline for tiles */
const spark=(vals,w=96,h=30)=>{const v=vals.map(x=>x==null?null:+x);const P=v.map((x,i)=>x==null?null:i).filter(x=>x!=null);if(P.length<2)return`<svg class="s2-spk" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${h-3}" y2="${h-3}" class="flat"/></svg>`;
  const vs=P.map(i=>v[i]),lo=Math.min(...vs),hi=Math.max(...vs),r=hi-lo||1;const pts=P.map(i=>({x:i/(v.length-1)*(w-6)+3,y:3+(1-(v[i]-lo)/r)*(h-8)}));const d=smooth(pts),l=pts[pts.length-1];
  return`<svg class="s2-spk" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="g" d="${d}"/><path d="${d}"/><circle cx="${l.x.toFixed(1)}" cy="${l.y.toFixed(1)}" r="2.6"/></svg>`};

/* count-up numbers: <b data-cu="123.4" data-dp="1"> */
const countUp=(scope)=>{$$('[data-cu]',scope).forEach(el=>{const to=+el.dataset.cu,dp=+el.dataset.dp||0,pre=el.dataset.pre||'',suf=el.dataset.suf||'',f=el.dataset.k?fmtK:(x=>fmt(x,dp));
  if(RM()||!isFinite(to)||el.dataset.done){el.textContent=pre+f(to)+suf;return}el.dataset.done=1;const t0=performance.now(),dur=Math.min(900,420+Math.log10(Math.abs(to)+1)*160);
  const st=n=>{const k=ease(Math.min(1,(n-t0)/dur));el.textContent=pre+f(to*k)+suf;if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)})};
const cu=(v,dp=0,o={})=>`<b class="${o.cls||''}" data-cu="${(+v).toFixed(dp)}" data-dp="${dp}"${o.k?' data-k="1"':''}${o.pre?` data-pre="${esc(o.pre)}"`:''}${o.suf?` data-suf="${esc(o.suf)}"`:''}>${o.pre||''}${o.k?fmtK(v):fmt(v,dp)}${o.suf||''}</b>`;
const delta=(a,b,o={})=>{if(b==null||a==null)return'';if(!b&&!a)return`<span class="s2-dl same">–</span>`;if(!b)return`<span class="s2-dl new">New</span>`;const d=a-b;if(Math.abs(d)<1e-9)return`<span class="s2-dl same">Same</span>`;
  const good=o.inv?d<0:d>0,txt=o.abs?(d>0?'+':'−')+(o.f?o.f(Math.abs(d)):fmt(Math.abs(d),o.dp||0)):(d>0?'+':'−')+Math.abs(Math.round(d/Math.abs(b)*100))+'%';
  return`<span class="s2-dl ${good?'up':'down'}">${d>0?I.up:I.down}${txt}</span>`};

/* ---------------------------------------------------------------- achievements (milestones from index.html, dressed as medals) */
const CAT={days:{n:'Consistency',ic:'cal'},workouts:{n:'Training',ic:'db'},best:{n:'Streaks',ic:'flame'},prUps:{n:'Strength',ic:'trophy'},meals:{n:'Nutrition',ic:'fork'}};
const TIERS=[
 {n:'Bronze',r:'Common',m:['#FFE9D2','#E6B488','#B97A44','#7A4A22','#3E230E']},
 {n:'Silver',r:'Rare',m:['#FFFFFF','#E2E5EA','#AEB4BE','#6F7682','#373B42']},
 {n:'Gold',r:'Epic',m:['#FFF8DA','#FBE08E','#E8B444','#A86E16','#5A3A08']},
 {n:'Platinum',r:'Legendary',m:['#FFFFFF','#E3EEF4','#AFC3D0','#6E8798','#2F4250']},
 {n:'Obsidian',r:'Mythic',m:['#E9E2FF','#A994FF','#5B45C9','#2A1D6E','#0E0A26']}];
const GRAPH=['#8A8D94','#55585F','#3A3C42','#26272B','#151619'];
const msAll=()=>{const d=D();if(!d)return[];const L=d.MS(),H=d.hist(),got=d.got();const byCat={};L.forEach(m=>{(byCat[m.k]=byCat[m.k]||[]).push(m)});
  return L.map(m=>{const c=byCat[m.k],i=c.indexOf(m),tier=c.length>1?Math.round(i/(c.length-1)*4):0;return{...m,cat:CAT[m.k]||{n:m.k,ic:'star'},tier:TIERS[tier],ti:tier,got:got[m.id]||null,have:Math.min(+H[m.k]||0,m.n),prog:Math.min(1,(+H[m.k]||0)/m.n)}})};
let bid=0;
const badge=(m,o={})=>{const id='sxb'+(++bid),on=!!m.got,st=on?m.tier.m:GRAPH,sz=o.size||64,ic=I[m.cat.ic]||I.star;
  const icon=ic.replace('<svg viewBox="0 0 24 24">','').replace('</svg>','');
  const C=2*Math.PI*52;
  return`<svg class="s2-bdg${on?' on':' lock'}" viewBox="-6 -6 112 124" width="${sz}" height="${Math.round(sz*1.107)}" aria-hidden="true"><defs>
   <linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${st[0]}"/><stop offset=".28" stop-color="${st[1]}"/><stop offset=".55" stop-color="${st[3]}"/><stop offset=".78" stop-color="${st[2]}"/><stop offset="1" stop-color="${st[4]}"/></linearGradient>
   <linearGradient id="${id}b" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${st[4]}"/><stop offset=".5" stop-color="${st[2]}"/><stop offset="1" stop-color="${st[1]}"/></linearGradient>
   <radialGradient id="${id}c" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="${st[1]}"/><stop offset=".55" stop-color="${st[2]}"/><stop offset="1" stop-color="${st[3]}"/></radialGradient>
   <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
   <clipPath id="${id}k"><path d="M50 4 92 28v52L50 104 8 80V28z"/></clipPath></defs>
   ${!on&&o.ring!==false?`<circle cx="50" cy="54" r="52" class="pr0"/><circle cx="50" cy="54" r="52" class="pr1" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C*(1-m.prog)).toFixed(1)}" transform="rotate(-90 50 54)"/>`:''}
   <path d="M50 4 92 28v52L50 104 8 80V28z" fill="url(#${id}a)"/>
   <path d="M50 12 85 32v44L50 96 15 76V32z" fill="url(#${id}b)"/>
   <path d="M50 17 80.5 34.5v39L50 91 19.5 73.5v-39z" fill="url(#${id}c)"/>
   <g transform="translate(33 20) scale(1.42)" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><g stroke="${on?'rgba(255,255,255,.55)':'rgba(255,255,255,.08)'}" transform="translate(0 .7)">${icon}</g><g stroke="${on?st[4]:'#0D0E10'}" opacity="${on?.92:.9}">${icon}</g></g>
   <text x="50" y="84" text-anchor="middle" class="bn" fill="${on?st[4]:'#0D0E10'}">${esc(String(m.n))}</text>
   <text x="50" y="84.8" text-anchor="middle" class="bn hl" fill="${on?'rgba(255,255,255,.35)':'rgba(255,255,255,.05)'}">${esc(String(m.n))}</text>
   ${on?`<g clip-path="url(#${id}k)"><rect class="shine" x="-60" y="-10" width="40" height="140" fill="url(#${id}s)" transform="skewX(-18)"/></g>`:`<g transform="translate(78 82)"><circle r="11" fill="#0B0C0E" stroke="#2A2C31"/><g transform="translate(-7 -7) scale(.58)" fill="none" stroke="#8A8D94" stroke-width="2.2" stroke-linecap="round">${I.lock.replace(/<\/?svg[^>]*>/g,'')}</g></g>`}
  </svg>`};

/* ---------------------------------------------------------------- shell */
const TABS=[['ov','Overview'],['body','Body'],['train','Training'],['nut','Nutrition']];
const mount=()=>{const sec=document.getElementById('log');if(!sec||root)return!!root;if(!D())return false;
  root=document.createElement('div');root.id='sx2';
  root.innerHTML=`<div class="s2-nav" role="tablist" aria-label="Stats sections">${TABS.map(([k,l])=>`<button role="tab" data-tab="${k}" aria-selected="${S.tab===k}">${l}</button>`).join('')}<span class="s2-ind" aria-hidden="true"></span></div><div class="s2-stage"><div class="s2-view"></div></div>`;
  sec.prepend(root);sec.classList.add('sx2');setTok(root);
  root.addEventListener('click',onClick);swipe();render(true);return true};
const navInd=()=>{const nav=$('.s2-nav',root),b=$(`[data-tab="${S.tab}"]`,nav),ind=$('.s2-ind',nav);if(!b||!ind)return;ind.style.setProperty('--x',b.offsetLeft+'px');ind.style.setProperty('--w',b.offsetWidth+'px');
  $$('[data-tab]',nav).forEach(x=>x.setAttribute('aria-selected',x===b))};
let lastDir=0;
let lastHtml='';
const render=(first)=>{if(!root)return;applySkin();bid=0;const v=$('.s2-view',root);const html=S.tab==='ov'?vOverview():S.tab==='body'?vBody():S.tab==='train'?vTrain():vNut();lastHtml=html;
  v.className='s2-view s2-v-'+S.tab+(first||RM()?'':lastDir>0?' s2-fromR':lastDir<0?' s2-fromL':' s2-fade');v.innerHTML=html;
  $$('.s2-in',v).forEach((el,i)=>el.style.setProperty('--i',Math.min(i,10)));
  requestAnimationFrame(()=>{navInd();after(v);countUp(v)});lastDir=0};
const go=tab=>{if(tab===S.tab)return;const a=TABS.findIndex(t=>t[0]===S.tab),b=TABS.findIndex(t=>t[0]===tab);lastDir=b>a?1:-1;S.tab=tab;saveS();haptic('sel');render();
  const nav=$('.s2-nav',root);if(nav){const r=nav.getBoundingClientRect();if(r.top<0)window.scrollTo({top:window.scrollY+r.top-4,behavior:RM()?'auto':'smooth'})}};
const swipe=()=>{let x0=null,y0=0,ok=false;const st=$('.s2-stage',root);
  st.addEventListener('touchstart',e=>{const t=e.target;if(t.closest('svg.s2-svg,.s2-hscroll,.s2-heat,input,select,textarea')){x0=null;return}x0=e.touches[0].clientX;y0=e.touches[0].clientY;ok=true},{passive:true});
  st.addEventListener('touchmove',e=>{if(x0==null||!ok)return;const dy=Math.abs(e.touches[0].clientY-y0);if(dy>24)ok=false},{passive:true});
  st.addEventListener('touchend',e=>{if(x0==null||!ok)return;const dx=e.changedTouches[0].clientX-x0,dy=Math.abs(e.changedTouches[0].clientY-y0);x0=null;if(Math.abs(dx)<70||Math.abs(dx)<dy*2)return;
    const i=TABS.findIndex(t=>t[0]===S.tab),j=i+(dx<0?1:-1);if(j>=0&&j<TABS.length)go(TABS[j][0])},{passive:true})};

/* deferred drawing that needs the laid-out width (charts, heatmap) */
let afterQ=[];const later=fn=>{afterQ.push(fn);return''};
const after=v=>{const q=afterQ;afterQ=[];q.forEach(fn=>{try{fn(v)}catch(e){console.warn('sx2',e)}})};

const seg=(name,opts,cur,cls='')=>`<div class="s2-seg ${cls}" role="group">${opts.map(([k,l])=>`<button data-${name}="${k}" aria-pressed="${k===cur}">${l}</button>`).join('')}</div>`;
const head=(t,right='')=>`<div class="s2-hd"><span class="s2-eye">${t}</span>${right}</div>`;

/* ---------------------------------------------------------------- OVERVIEW */
const weekMetrics=(endMon,count)=>{const out=[];for(let i=count-1;i>=0;i--){const a=add(endMon,-7*i),b=i===0?T():add(a,6);out.push(metrics(span(a,b)))}return out};
const TILES={
 workouts:{l:'Workouts',ic:'db',v:M=>M.woDone,f:v=>fmt(v)},
 streak:{l:'Streak',ic:'flame',v:()=>D().dayStreak(),f:v=>fmt(v),suf:' days',nodelta:1},
 vol:{l:'Volume',ic:'db',v:M=>M.vol,f:v=>fmtK(v),suf:' lb',k:1},
 dist:{l:'Distance',ic:'route',v:M=>M.dist,f:v=>fmt(v,1),dp:1},
 prs:{l:'Records',ic:'trophy',v:M=>M.prs,f:v=>fmt(v)},
 time:{l:'Training time',ic:'clock',v:M=>M.timeMs,f:v=>fmtDur(v),dur:1},
 xp:{l:'XP earned',ic:'bolt',v:M=>M.xp,f:v=>fmtK(v),k:1},
 cons:{l:'Consistency',ic:'cal',v:M=>M.n?Math.round(M.goalDays/M.n*100):0,f:v=>v+'%',suf:'%'}};
const tileOrder=(hist)=>{const X=data(),p=X.plan,t=X.today,a28=add(t,-27);const recent=k=>Object.keys(k).some(d=>d>=a28);
  const sc={workouts:Object.keys(p.W||{}).length?92:40,cons:80,streak:70,xp:58,vol:recent(X.vol)?76:18,dist:recent(X.run)?86:12,prs:X.prlog.some(x=>x.d>=add(t,-90))?66:24,time:hist.some(m=>m.timeMs>0)?52:14};
  const g=String(p.goal||'')+' '+String(p.mode||'')+' '+String(p.sport||'');if(/str|build|bulk/i.test(g)){sc.vol+=10;sc.prs+=8}if(/run|endur|cardio/i.test(g))sc.dist+=20;if(/cut|lose/i.test(g))sc.cons+=6;
  return Object.keys(TILES).sort((a,b)=>sc[b]-sc[a])};
const vOverview=()=>{const X=data(),d=D(),t=X.today,w0=monday(t),days=span(w0,t),full=span(w0,add(w0,6));
  const M=metrics(days),hist=weekMetrics(w0,8);
  const cmpOf=(k)=>{if(TILES[k].nodelta)return null;if(S.cmp==='prev')return TILES[k].v(metrics(span(add(w0,-7),add(t,-7))));const vs=[1,2,3,4].map(i=>TILES[k].v(metrics(span(add(w0,-7*i),add(t,-7*i)))));return sum(vs)/4};
  const planned=full.filter(k=>X.schedDows.has(dowOf(k))).length;
  const ringV=planned?Math.min(1,M.woDone/planned):(days.length?M.goalDays/days.length:0),C=2*Math.PI*46;
  const dots=full.map(k=>{const i=dayInfo(k),st=i.done?'wo':i.state;return`<button class="s2-wd ${st}${k===t?' tdy':''}" data-day="${k}" aria-label="${fd(k,{weekday:'long'})}: ${st==='wo'?'workout done':st==='full'?'goals hit':st==='part'?'partly done':st==='rest'?'recovery day':st==='fut'?'upcoming':'nothing logged'}"><span>${dowOf(k)[0]}</span><i></i></button>`}).join('');
  const order=tileOrder(hist),prim=order.slice(0,4),rest=order.slice(4);
  const tile=(k,i)=>{const T0=TILES[k],v=T0.v(M),c=cmpOf(k),sp=spark(hist.map(m=>k==='streak'?null:T0.v(m)));
    const val=T0.dur?`<b>${fmtDur(v)}</b>`:k==='cons'?cu(v,0,{suf:'%'}):k==='streak'?cu(v,0):cu(v,T0.dp||0,{k:T0.k});
    const sub=k==='workouts'&&planned?`<em>of ${planned}</em>`:k==='streak'?`<em>best ${d.bestStreak()}</em>`:k==='dist'?`<em>${X.unit}</em>`:k==='vol'?`<em>lb</em>`:'';
    return`<button class="s2-tile s2-in${S.ovMet===k?' sel':''}" data-met="${k}"><span class="s2-tl">${I[T0.ic]}${T0.l}</span><span class="s2-tv">${val}${sub}</span><span class="s2-tf">${c==null?'<span class="s2-dl same">&nbsp;</span>':delta(v,c,T0.dur?{abs:1,f:fmtDur}:{})}${sp}</span></button>`};
  if(!S.ovMet||!TILES[S.ovMet]||S.ovMet==='streak')S.ovMet=prim.find(k=>k!=='streak')||'workouts';
  const lastW=add(w0,-7),lw=metrics(span(lastW,add(lastW,6))),showLast=lw.active>0,rw=showLast?lastW:w0;
  const rm=showLast?lw:M;
  later(v=>{drawOvChart(v,w0);drawHeat(v)});
  return`
  <div class="s2-hero s2-in">
   <div class="s2-lines" aria-hidden="true"><svg viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M-10 197C90 189 170 201 260 188S360 172 410 178"/><path class="b" d="M-10 204C100 199 180 206 270 196S370 184 410 188"/></svg></div>
   <div class="s2-herot">
    <div class="s2-ring"><svg viewBox="0 0 108 108" aria-hidden="true"><circle cx="54" cy="54" r="46" class="r0"/><circle cx="54" cy="54" r="46" class="rg" stroke-dasharray="${C.toFixed(1)}" style="--off:${(C*(1-ringV)).toFixed(1)};--c:${C.toFixed(1)}" transform="rotate(-90 54 54)"/><circle cx="54" cy="54" r="46" class="r1" stroke-dasharray="${C.toFixed(1)}" style="--off:${(C*(1-ringV)).toFixed(1)};--c:${C.toFixed(1)}" transform="rotate(-90 54 54)"/></svg>
     <div class="s2-ringv"><div class="s2-rn">${planned?`${cu(M.woDone)}<small>/${planned}</small>`:`${cu(M.goalDays)}<small>/${days.length}</small>`}</div><span>${planned?'workouts':'goal days'}</span></div></div>
    <div class="s2-herom"><span class="s2-eye">Week ${isoWeek(t)} · ${fd(w0)} – ${fd(add(w0,6))}</span>
     <div class="s2-big2"><div>${cu(d.dayStreak())}<span>day streak</span></div><div>${cu(M.xp,0,{k:1})}<span>XP this week</span></div></div>
     <div class="s2-wk">${dots}</div></div>
   </div>
  </div>
  <div class="s2-row s2-in">${head('This week')}${seg('cmp',[['prev','vs last week'],['avg','vs 4-wk avg']],S.cmp,'sm')}</div>
  <div class="s2-tiles">${prim.map(tile).join('')}</div>
  <div class="s2-tiles s2-more${S.more?' on':''}" ${S.more?'':'hidden'}>${rest.map(tile).join('')}</div>
  <button class="s2-moreb s2-in" data-a="more" aria-expanded="${S.more}">${S.more?'Show less':'All 8 stats'}<i>${I.chev}</i></button>
  <div class="s2-card s2-in" id="s2ovc"><div class="s2-ch"><div><span class="s2-eye">${esc(TILES[S.ovMet].l)} · last 8 weeks</span><div class="s2-cv" id="s2ovv"></div></div></div><div class="s2-chart" id="s2ovch"></div></div>
  <button class="s2-recap s2-in" data-a="recap" data-wk="${rw}">
   <div class="s2-rcl" aria-hidden="true"></div>
   <div class="s2-rct"><span class="s2-eye">${showLast?'Weekly recap':'Week so far'}</span><b>Week ${isoWeek(rw)} DIALED</b><span>${fd(rw)} – ${fd(showLast?add(rw,6):t)}</span></div>
   <div class="s2-rcs"><div><b>${rm.woDone}</b><span>workouts</span></div><div><b>${rm.prs}</b><span>records</span></div><div><b>${fmtK(rm.xp)}</b><span>XP</span></div></div>
   <span class="s2-rcgo">${I.chev}</span></button>
  ${consCard()}
  ${achPreview()}`};
const drawOvChart=(v,w0)=>{const k=S.ovMet,T0=TILES[k],h=weekMetrics(w0,8),host=$('#s2ovch',v);if(!host)return;
  const vals=h.map(m=>T0.v(m)),valid=vals.filter((x,i)=>i<7),avg=valid.length?sum(valid)/valid.length:0;
  const bars=h.map((m,i)=>({t:ms(add(w0,-7*(7-i))),v:vals[i],l:'Week of '+fd(add(w0,-7*(7-i))),hi:i===7}));
  const fv=x=>T0.dur?fmtDur(x):k==='cons'?Math.round(x)+'%':k==='dist'?fmt(x,1)+' '+data().unit:T0.k?fmtK(x)+(k==='vol'?' lb':''):fmt(x);
  $('#s2ovv',v).innerHTML=`<b>${fv(vals[7])}</b><span>this week · 7-wk avg ${fv(avg)}</span>`;
  chart(host,{kind:'bar',bars,ref:avg>0?{v:avg,l:'Avg'}:null,x0:bars[0].t,x1:bars[7].t,h:168,bw:26,label:T0.l+' by week',yfmt:x=>T0.dur?Math.round(x/36e5)+'h':k==='cons'?Math.round(x)+'%':fmtK(x),
    xticks:[bars[0].t,bars[4].t,bars[7].t],slotX:(t,pl,iw)=>{const i=bars.findIndex(b=>b.t===t);return pl+iw/8*(i+.5)},xfmt:t=>t===bars[7].t?'This wk':fd(key(t)),
    tip:b=>`<b>${fv(b.v)}</b><span>${esc(b.l)}</span>`,vfmt:fv,empty:{t:'Nothing to chart yet',b:'Finish a workout or log a day and your weeks fill in here.',ic:I[T0.ic]}})};

/* consistency heatmap */
const consCard=()=>{const d=D(),X=data(),t=X.today,w0=monday(t),wd=span(w0,t);const kept=wd.filter(k=>{const s=dayInfo(k).state;return s==='full'}).length,rest=wd.filter(k=>dayInfo(k).state==='rest').length;
  return`<div class="s2-card s2-in" id="s2cons"><div class="s2-ch"><span class="s2-eye">Consistency</span><span class="s2-tag">${d.dayStreak()?d.dayStreak()+'-day streak':'Start a streak today'}</span></div>
   <div class="s2-heat" id="s2heat" role="grid" aria-label="Daily consistency, last weeks"></div>
   <div class="s2-leg"><span><i class="full"></i>Goals hit</span><span><i class="part"></i>Partial</span><span><i class="rest"></i>Recovery</span><span><i class="none"></i>No log</span></div>
   <div class="s2-cst"><div>${cu(d.dayStreak())}<span>current streak</span></div><div>${cu(d.bestStreak())}<span>longest streak</span></div><div><b>${kept}<small>/${wd.length}</small></b><span>goal days this week${rest?` · ${rest} recovery`:''}</span></div></div>
   <p class="s2-note">A day counts when you hit ${d.cap(t)-1} of your ${d.cap(t)} daily goals. Planned rest days stay neutral.</p></div>`};
const drawHeat=v=>{const el=$('#s2heat',v);if(!el)return;const W=el.clientWidth||330,cell=W<340?15:17,gap=4,cols=Math.max(8,Math.min(26,Math.floor((W-22)/(cell+gap))));const t=T(),w0=monday(t),start=add(w0,-7*(cols-1));
  let h=`<div class="s2-hm" style="--cols:${cols};--cell:${cell}px">`;['M','','W','','F','',''].forEach((l,i)=>{h+=`<span class="s2-hd0" style="grid-row:${i+1};grid-column:1">${l}</span>`});
  for(let c=0;c<cols;c++){const wk=add(start,7*c);const mo=new Date(wk+'T12:00:00');if(c===0||mo.getDate()<=7)h+=`<span class="s2-hmo" style="grid-column:${c+2}">${mo.toLocaleDateString(undefined,{month:'short'})}</span>`;
    for(let r=0;r<7;r++){const k=add(wk,r),i=dayInfo(k);h+=`<button class="s2-hc ${i.state}${k===t?' tdy':''}" style="grid-row:${r+2};grid-column:${c+2}" data-day="${k}" aria-label="${fd(k,{weekday:'short',month:'short',day:'numeric'})}: ${i.state==='full'?'goals hit':i.state==='part'?'partial':i.state==='rest'?'recovery':i.state==='fut'?'upcoming':i.state==='pre'?'before you started':'no log'}"></button>`}}
  el.innerHTML=h+'</div>';el.scrollLeft=el.scrollWidth};
const achPreview=()=>{const L=msAll();if(!L.length)return'';const got=L.filter(m=>m.got).sort((a,b)=>(b.got||'').localeCompare(a.got||'')||b.ti-a.ti),next=L.filter(m=>!m.got).sort((a,b)=>b.prog-a.prog||a.n-b.n);
  const show=[...got.slice(0,2),...next.slice(0,5-Math.min(2,got.length))].slice(0,5);const nx=next[0];
  return`<div class="s2-card s2-in s2-ach"><button class="s2-ch s2-chb" data-a="ach"><span class="s2-eye">Achievements</span><span class="s2-tag">${got.length} of ${L.length}${I.chev}</span></button>
   <div class="s2-achr">${show.map(m=>`<button class="s2-ab" data-badge="${esc(m.id)}">${badge(m,{size:56})}<span>${esc(m.t)}</span>${m.got?'':`<em>${m.have}/${m.n}</em>`}</button>`).join('')}</div>
   ${nx?`<div class="s2-nx"><span>Next: <b>${esc(nx.t)}</b></span><span>${nx.n-nx.have} ${(({days:'active day',workouts:'workout',best:'streak day',prUps:'record',meals:'meal'})[nx.k]||'')+(nx.n-nx.have===1?'':'s')} to go</span></div><div class="s2-bar"><i style="--p:${(nx.prog*100).toFixed(1)}%"></i></div>`:''}</div>`};

/* ---------------------------------------------------------------- BODY */
const MEAS=[['waist','Waist','in',1],['chest','Chest','in',0],['hips','Hips','in',1],['arms','Arms','in',0],['thighs','Thighs','in',0],['bf','Body fat','%',1]];
const measAll=()=>(store.get('meas',[])||[]).filter(x=>x&&x.d&&x.k&&+x.v>0).sort((a,b)=>a.d<b.d?-1:1);
const cutting=()=>{const X=data(),L=X.L,g=X.plan.gw,s=L.length?L[0].w:X.plan.start;return g&&s?g<s:/cut|lose/i.test(String(X.plan.mode)+String(X.plan.goal))};
const slope=(pts)=>{if(pts.length<3)return null;const t0=ms(pts[0].d),xs=pts.map(p=>(ms(p.d)-t0)/(7*DAY)),ys=pts.map(p=>p.w),n=xs.length,mx=sum(xs)/n,my=sum(ys)/n;let a=0,b=0;xs.forEach((x,i)=>{a+=(x-mx)*(ys[i]-my);b+=(x-mx)*(x-mx)});if(!b||xs[n-1]-xs[0]<10/7)return null;return a/b};
const vBody=()=>{const X=data(),L=X.L,t=X.today,goal=X.plan.gw||null,last=L[L.length-1];
  if(!last)return`<div class="s2-hero s2-in s2-bempty"><span class="s2-ei">${I.scale}</span><b>Start your weight trend</b><p>Weigh in a few mornings a week, same time, before food. DIALED smooths the day-to-day noise into a 7-day average.</p><button class="s2-btn" data-a="weigh">${I.plus}Log your weight</button></div>${measCard()}`;
  const a7=avg7(L,t)??avg7(L,last.d),n7=L.filter(x=>x.d>=add(t,-6)).length,start=L[0].w,cut=cutting();
  const a7p=avg7(L,add(t,-7)),wk=a7!=null&&a7p!=null?a7-a7p:null,since=a7!=null?a7-start:null;
  const sl=slope(L.filter(x=>x.d>=add(t,-27)));const toward=goal&&sl!=null&&a7!=null&&((goal<a7&&sl<-.05)||(goal>a7&&sl>.05));
  const eta=toward?add(t,Math.round(Math.abs((a7-goal)/sl)*7)):null;
  let gp='';if(goal&&start&&start!==goal){const cur=a7??last.w,p=Math.max(0,Math.min(1,(start-cur)/(start-goal))),left=Math.abs(cur-goal),done=(start>goal&&cur<=goal)||(start<goal&&cur>=goal);
    gp=`<div class="s2-goal"><div class="s2-gl"><span>Start ${fmt(start,1)}</span><span>${done?'Goal reached':`${fmt(left,1)} lb to go`}</span><span>Goal ${fmt(goal,1)}</span></div><div class="s2-bar big"><i style="--p:${(p*100).toFixed(1)}%"></i></div></div>`}
  const st=(lbl,v,o={})=>`<div class="s2-ms"><span>${lbl}</span><div class="s2-mv">${v}</div>${o.sub?`<em>${o.sub}</em>`:''}</div>`;
  const sgn=(x,dp=1)=>x==null?'<b>–</b>':`<b class="${Math.abs(x)<.05?'':((x<0)===cut?'good':'bad')}">${x>0?'+':x<0?'−':''}${fmt(Math.abs(x),dp)}<small>lb</small></b>`;
  later(v=>drawWeight(v));
  return`<div class="s2-hero s2-in s2-bh">
   <div class="s2-lines" aria-hidden="true"><svg viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M-10 197C90 189 170 201 260 188S360 172 410 178"/></svg></div>
   <div class="s2-wpair"><div class="cur"><span class="s2-eye">Latest weigh-in</span><div class="s2-wv">${cu(last.w,1)}<em>lb</em></div><span class="s2-sm">${last.d===t?'Today':fd(last.d,{weekday:'short',month:'short',day:'numeric'})}</span></div>
    <div class="avg"><span class="s2-eye"><i class="s2-lgl"></i>7-day average</span><div class="s2-wv">${a7!=null?cu(a7,1):'<b>–</b>'}<em>lb</em></div><span class="s2-sm">${n7} weigh-in${n7===1?'':'s'} this week</span></div></div>
   ${gp}
   <div class="s2-acts"><button class="s2-btn" data-a="weigh">${I.plus}Log weight</button><button class="s2-btn ghost" data-a="goal">${goal?'Edit goal':'Set goal'}</button></div>
  </div>
  <div class="s2-card s2-in"><div class="s2-ch"><span class="s2-eye">Weight trend</span>${seg('rb',[['W','W'],['M','M'],['3M','3M'],['Y','Y'],['ALL','All']],S.rng.body,'sm')}</div>
   <div class="s2-chart" id="s2wch"></div>
   <div class="s2-key"><span><i class="dot"></i>Weigh-in</span><span><i class="ln"></i>7-day average</span>${goal?'<span><i class="gl"></i>Goal</span>':''}</div></div>
  <div class="s2-strip s2-in">${st('This week',sgn(wk),{sub:'7-day avg'})}${st('Since start',sgn(since),{sub:fd(L[0].d)})}${st('Pace',sl==null?'<b>–</b>':sgn(sl,2),{sub:'per week'})}${st('Goal date',eta?`<b>${fd(eta)}</b>`:'<b>–</b>',{sub:eta?'at this pace':goal?'needs 2+ wks':'set a goal'})}</div>
  ${measCard()}
  <details class="s2-card s2-in s2-hist"><summary><span class="s2-eye">All weigh-ins</span><span class="s2-tag">${L.length}${I.chev}</span></summary>
   <div class="s2-wl">${L.slice().reverse().slice(0,120).map((x,i,a)=>{const pv=a[i+1];const df=pv?x.w-pv.w:null;return`<div class="s2-wr"><span>${fd(x.d,{weekday:'short',month:'short',day:'numeric',year:x.d.slice(0,4)!==t.slice(0,4)?'numeric':undefined})}</span><b>${fmt(x.w,1)}</b><em class="${df==null||Math.abs(df)<.05?'':((df<0)===cut?'good':'bad')}">${df==null?'':(df>0?'+':df<0?'−':'')+fmt(Math.abs(df),1)}</em><button data-delw="${x.d}" aria-label="Delete ${fd(x.d)} weigh-in">${I.x}</button></div>`}).join('')}</div></details>`};
const drawWeight=v=>{const host=$('#s2wch',v);if(!host)return;const X=data(),L=X.L,rd=rangeDays(S.rng.body,L[0]&&L[0].d),a=rd[0],t=X.today;
  const inR=L.filter(x=>x.d>=a&&x.d<=t),first=inR[0];const x0=first?ms(first.d>a?first.d:a):ms(a);
  const dots=inR.map(x=>({t:ms(x.d),v:x.w,d:x.d})),line=inR.map(x=>({t:ms(x.d),v:avg7(L,x.d),d:x.d}));
  chart(host,{kind:'line',line,dots,goal:X.plan.gw?{v:X.plan.gw,l:'Goal '+fmt(X.plan.gw,1)}:null,x0:inR.length>1?x0:ms(a),x1:ms(t),h:210,label:'Weight, '+S.rng.body,yfmt:x=>fmt(x,Math.abs(x)%1?1:0),
    xfmt:t2=>{const k=key(t2);return S.rng.body==='W'?fd(k,{weekday:'short'}):S.rng.body==='Y'||S.rng.body==='ALL'?fd(k,{month:'short',year:'2-digit'}):fd(k)},
    tip:p=>{const a7=avg7(L,p.d);return`<b>${fmt(p.v,1)} lb</b><span>${fd(p.d,{weekday:'short',month:'short',day:'numeric'})}</span>${a7!=null?`<span class="av">7-day avg ${fmt(a7,1)}</span>`:''}`},vfmt:x=>fmt(x,1)+' lb',
    empty:{t:inR.length===1?'One weigh-in in this range':'No weigh-ins in this range',b:'Two or more draw your trend line. Missing days are left out, never guessed.',cta:'Log weight',act:'weigh',ic:I.scale}})};
const measCard=()=>{const A0=measAll(),cut=cutting();const cells=MEAS.map(([k,l,u,inv])=>{const L=A0.filter(x=>x.k===k),last=L[L.length-1],f=L[0];const df=last&&f&&L.length>1?last.v-f.v:null;
   const good=df==null?'':Math.abs(df)<.05?'':(inv?(df<0)===cut||(k==='bf'&&df<0):df>0)?'good':'bad';
   return`<button class="s2-mc" data-meas="${k}"><span>${l}</span>${last?`<b>${fmt(last.v,1)}<small>${u}</small></b><em class="${good}">${df==null?fd(last.d):(df>0?'+':df<0?'−':'')+fmt(Math.abs(df),1)+' '+u}</em>`:`<b class="add">${I.plus}</b><em>Add</em>`}</button>`}).join('');
  return`<div class="s2-card s2-in"><div class="s2-ch"><span class="s2-eye">Measurements</span><button class="s2-link" data-a="meas">${I.plus}Add</button></div><div class="s2-mg">${cells}</div></div>`};

/* ---------------------------------------------------------------- TRAINING */
const exSeries=n=>{const X=data(),by={};const put=(d,w,full)=>{if(!d||!(w>0))return;const o=by[d];if(!o||w>o.w)by[d]={d,w,full:!!full||(o&&o.full&&o.w===w)}};
  (X.WH[n]||[]).forEach(x=>put(x.d,+x.w,+x.c>=+x.n&&+x.n>0));X.prlog.filter(x=>x.n===n).forEach(x=>put(x.d,+x.w,1));X.prhist.filter(x=>x.n===n).forEach(x=>put(x.d,+x.w,1));
  const p=X.prs[n];if(p&&p.d)put(p.d,+p.w,1);return Object.values(by).sort((a,b)=>a.d<b.d?-1:1)};
const exNames=()=>{const X=data();return[...new Set([...Object.keys(X.prs),...Object.keys(X.WH).filter(n=>(X.WH[n]||[]).some(x=>+x.w>0)),...X.prhist.map(x=>x.n)])]};
const recentPRs=()=>{const X=data(),out=[];const all={};exNames().forEach(n=>{all[n]=exSeries(n)});
  X.prlog.forEach(e=>{const s=all[e.n]||[],prev=s.filter(x=>x.d<e.d||(x.d===e.d&&x.w<e.w)).reduce((m,x)=>Math.max(m,x.w),0)||(X.prs[e.n]&&X.prs[e.n].w===e.w?+X.prs[e.n].from||0:0);out.push({n:e.n,w:+e.w,d:e.d,prev:prev&&prev<e.w?prev:null})});
  Object.entries(X.prs).forEach(([n,p])=>{if(!X.prlog.some(e=>e.n===n&&+e.w===+p.w))out.push({n,w:+p.w,d:p.d||'',prev:+p.from||null,base:!p.from})});
  const seen=new Set();return out.sort((a,b)=>(b.d||'').localeCompare(a.d||'')).filter(x=>{const k=x.n+'|'+x.w;if(seen.has(k))return false;seen.add(k);return true})};
const buckets=(days,r)=>{const span0=days.length,g=r==='W'||r==='M'?'d':r==='3M'||(r==='ALL'&&span0<=180)?'w':'m';const o=[];
  if(g==='d')days.forEach(k=>o.push({a:k,b:k,days:[k],l:fd(k,{weekday:'short',month:'short',day:'numeric'})}));
  else if(g==='w'){let a=monday(days[0]);while(a<=days[days.length-1]){const b=add(a,6),ds=days.filter(k=>k>=a&&k<=b);if(ds.length)o.push({a,b,days:ds,l:'Week of '+fd(a)});a=add(a,7)}}
  else{const m={};days.forEach(k=>{const mk=k.slice(0,7);(m[mk]=m[mk]||[]).push(k)});Object.entries(m).forEach(([mk,ds])=>o.push({a:ds[0],b:ds[ds.length-1],days:ds,l:new Date(mk+'-15T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'})}))}
  return{g,o}};
const TM={vol:{l:'Volume',f:v=>fmtK(v)+' lb',y:fmtK,v:(M)=>M.vol},wo:{l:'Workouts',f:v=>fmt(v)+(v===1?' workout':' workouts'),y:v=>fmt(v),v:M=>M.woDone},time:{l:'Time',f:v=>fmtDur(v),y:v=>Math.round(v/36e5*10)/10+'h',v:M=>M.timeMs},dist:{l:'Distance',f:null,y:v=>fmt(v,v<10?1:0),v:M=>M.dist}};
const firstTrainDay=()=>{const X=data();const ks=[...Object.keys(X.wo),...Object.keys(X.run),...Object.keys(X.vol)].sort();return ks[0]||null};
const vTrain=()=>{const X=data(),r=S.rng.train,days=rangeDays(r,firstTrainDay()),n=days.length,M=metrics(days),P=r==='ALL'?null:metrics(span(add(days[0],-n),add(days[0],-1)));
  const u=X.unit,sm=(k,v,o={})=>`<div class="s2-ms"><span>${k}</span><div class="s2-mv">${v}</div>${P?delta(o.cur,o.prev,o.d||{}):''}</div>`;
  later(v=>drawTrain(v,days));
  const prs=recentPRs(),exs=exNames().map(nm=>({n:nm,s:exSeries(nm)})).filter(e=>e.s.length>=1).sort((a,b)=>(b.s[b.s.length-1].d||'').localeCompare(a.s[a.s.length-1].d||'')||b.s.length-a.s.length);
  const runs=X.acts.filter(a=>a.day>=days[0]).sort((a,b)=>b.start-a.start),rk=sum(runs.map(a=>a.km)),rt=sum(runs.map(a=>a.mov)),longest=runs.reduce((m,a)=>a.km>m.km?a:m,{km:0});
  return`<div class="s2-row s2-in">${head(r==='ALL'?'All time':'Last '+(r==='W'?'7 days':r==='M'?'30 days':r==='3M'?'3 months':'year'))}${seg('rt',[['W','W'],['M','M'],['3M','3M'],['Y','Y'],['ALL','All']],r,'sm')}</div>
  <div class="s2-strip four s2-in">${sm('Workouts',cu(M.woDone),{cur:M.woDone,prev:P&&P.woDone})}${sm('Volume',`${cu(M.vol,0,{k:1})}<small>lb</small>`,{cur:M.vol,prev:P&&P.vol})}${sm('Time',`<b>${fmtDur(M.timeMs)}</b>`,{cur:M.timeMs,prev:P&&P.timeMs})}${sm('Distance',`${cu(M.dist,1)}<small>${u}</small>`,{cur:M.dist,prev:P&&P.dist})}</div>
  ${P?`<p class="s2-note s2-in">Arrows compare with the ${n} days before.</p>`:''}
  <div class="s2-card s2-in"><div class="s2-ch">${seg('tm',[['vol','Volume'],['wo','Workouts'],['time','Time'],['dist','Distance']],S.met.train,'chips')}</div><div class="s2-cv" id="s2tv"></div><div class="s2-chart" id="s2tch"></div></div>
  <div class="s2-card s2-in"><div class="s2-ch"><span class="s2-eye">Personal records</span><div class="s2-chr"><button class="s2-link" data-a="exh">${I.search}History</button><button class="s2-link" data-a="addpr">${I.plus}Add past</button></div></div>
   ${prs.length?`<div class="s2-prl">${prs.slice(0,5).map(p=>`<button class="s2-pr" data-ex="${esc(p.n)}"><span class="s2-pri">${I.trophy}</span><span class="s2-prn"><b>${esc(p.n)}</b><em>${p.d?fd(p.d,{month:'short',day:'numeric',year:p.d.slice(0,4)!==X.today.slice(0,4)?'numeric':undefined}):''}${p.base?' · first record':p.prev?` · was ${fmt(p.prev)} lb`:''}</em></span><span class="s2-prv"><b>${fmt(p.w)}<small>lb</small></b>${p.prev?`<span class="s2-dl up">${I.up}+${fmt(p.w-p.prev,p.w%1||p.prev%1?1:0)}</span>`:''}</span></button>`).join('')}</div>`
    :`<div class="s2-mini-empty"><b>Records find you</b><p>Log weights in your workouts. When you beat your best, DIALED records it and celebrates. You can also add past bests.</p></div>`}
  </div>
  ${exs.length?`<div class="s2-in"><div class="s2-row">${head('Strength progression')}<span class="s2-tag">${exs.length} lift${exs.length===1?'':'s'}</span></div><div class="s2-hscroll">${exs.slice(0,8).map(e=>{const s=e.s,best=Math.max(...s.map(x=>x.w)),a90=s.filter(x=>x.d>=add(X.today,-90)),ch=a90.length>1?a90[a90.length-1].w-a90[0].w:null;
    return`<button class="s2-lift" data-ex="${esc(e.n)}"><span class="s2-eye">${esc(e.n)}</span><b>${fmt(best)}<small>lb best</small></b>${spark(s.slice(-12).map(x=>x.w),132,36)}<em>${ch==null?(s.length===1?'1 session':''):ch>0?`<span class="s2-dl up">${I.up}+${fmt(ch)} lb</span> 90 days`:ch<0?`<span class="s2-dl down">${I.down}${fmt(ch)} lb</span> 90 days`:'Holding · 90 days'}</em></button>`}).join('')}</div></div>`:''}
  <div class="s2-card s2-in"><div class="s2-ch"><span class="s2-eye">Running</span>${runs.length?`<span class="s2-tag">${runs.length} run${runs.length===1?'':'s'}</span>`:''}</div>
   ${runs.length?`<div class="s2-strip four in">${[['Distance',`<b>${fmt(distU(rk,u),1)}<small>${u}</small></b>`],['Time',`<b>${fmtDur(rt)}</b>`],['Avg pace',`<b>${fmtPace(rt/Math.max(.01,distU(rk,u)))}<small>/${u}</small></b>`],['Longest',`<b>${fmt(distU(longest.km,u),1)}<small>${u}</small></b>`]].map(([a,b])=>`<div class="s2-ms"><span>${a}</span>${b}</div>`).join('')}</div>
    <div class="s2-runs">${runs.slice(0,3).map(a=>`<div class="s2-run">${route(a.preview)}<div><b>${esc(a.name||'Run')}</b><span>${fd(a.day,{weekday:'short',month:'short',day:'numeric'})}</span></div><div class="r"><b>${fmt(distU(a.km,u),2)} ${u}</b><span>${fmtPace(a.mov/Math.max(.01,distU(a.km,u)))} /${u}</span></div></div>`).join('')}</div>`
   :`<div class="s2-mini-empty"><b>No runs in this range</b><p>Runs you track with DIALED show distance, pace and routes here.</p><button class="s2-btn ghost sm" data-a="run">${I.shoe}Start a run</button></div>`}</div>`};
const route=pts=>{if(!Array.isArray(pts)||pts.length<2)return`<span class="s2-rt"></span>`;const la=pts.map(p=>p[0]),lo=pts.map(p=>p[1]),a=Math.min(...la),b=Math.max(...la),c=Math.min(...lo),d=Math.max(...lo),s=Math.max(b-a,(d-c)*.72)||1;
  const P=pts.map(p=>[(4+((p[1]-c)*.72)/s*36).toFixed(1),(40-(p[0]-a)/s*36).toFixed(1)]);return`<svg class="s2-rt" viewBox="0 0 44 44" aria-hidden="true"><polyline class="g" points="${P.map(p=>p.join(',')).join(' ')}"/><polyline points="${P.map(p=>p.join(',')).join(' ')}"/></svg>`};
const drawTrain=(v,days)=>{const host=$('#s2tch',v);if(!host)return;const X=data(),k=S.met.train,TT=TM[k],{g,o}=buckets(days,S.rng.train);const fv=k==='dist'?(x=>fmt(x,1)+' '+X.unit):TT.f;
  const bars=o.map(b=>({t:ms(b.a),v:TT.v(metrics(b.days)),l:b.l,days:b.days.length}));const tot=sum(bars.map(b=>b.v)),nz=bars.filter(b=>b.v>0),avg=nz.length?tot/bars.length:0;
  $('#s2tv',v).innerHTML=!tot?'':`<b>${fv(tot)}</b><span>${g==='d'?'avg '+fv(avg)+' a day':g==='w'?'avg '+fv(avg)+' a week':'avg '+fv(avg)+' a month'}</span>`;
  const xt=bars.length>2?[bars[0].t,bars[Math.floor(bars.length/2)].t,bars[bars.length-1].t]:bars.map(b=>b.t);
  chart(host,{kind:'bar',bars,ref:avg>0&&bars.length>3?{v:avg,l:'Avg'}:null,x0:bars[0].t,x1:bars[bars.length-1].t,h:184,bw:g==='d'&&bars.length>14?10:22,label:TT.l,yfmt:TT.y,xticks:xt,
    slotX:(t,pl,iw)=>{const i=bars.findIndex(b=>b.t===t);return pl+iw/bars.length*(i+.5)},xfmt:t=>{const kk=key(t);return g==='m'?fd(kk,{month:'short'}):g==='w'?fd(kk):S.rng.train==='W'?fd(kk,{weekday:'short'}):fd(kk)},
    tip:b=>`<b>${fv(b.v)}</b><span>${esc(b.l)}</span>`,tipMissing:1,vfmt:fv,empty:{t:k==='dist'?'No runs in this range':'No training in this range',b:k==='dist'?'Track a run and your distance shows up here.':'Tick sets in a workout and your volume, time and sessions build here.',cta:k==='dist'?'Start a run':'Go to workouts',act:k==='dist'?'run':'train',ic:k==='dist'?I.route:I.db}})};

/* ---------------------------------------------------------------- NUTRITION */
const NM={cal:{l:'Calories',u:'cal',g:'cal'},p:{l:'Protein',u:'g',g:'p'},c:{l:'Carbs',u:'g',g:'c'},f:{l:'Fat',u:'g',g:'f'}};
const vNut=()=>{const X=data(),G=D().goals()||{},r=S.rng.nut,days=rangeDays(r),F=days.map(k=>({k,f:dayFood(k)})),Lg=F.filter(x=>x.f),n=days.length;
  later(v=>drawNut(v,F));
  if(!Lg.length)return`<div class="s2-row s2-in">${head('Nutrition')}${seg('rn',[['W','W'],['M','M'],['3M','3M']],r,'sm')}</div><div class="s2-hero s2-in s2-bempty"><span class="s2-ei">${I.fork}</span><b>No meals logged in this range</b><p>Scan or add meals in Food. Averages here only count days you actually logged, so a missed day never drags your numbers to zero.</p><button class="s2-btn" data-a="food">${I.plus}Log a meal</button></div>${logCard()}`;
  const av=k=>sum(Lg.map(x=>x.f[k]))/Lg.length,cal=av('cal'),pro=av('p'),cb=av('c'),fat=av('f');
  const within=x=>G.cal&&Math.abs(x.f.cal-G.cal)<=G.cal*.1,calHit=Lg.filter(within).length,pHit=G.p?Lg.filter(x=>x.f.p>=G.p*.95).length:0;
  const kc=pro*4+cb*4+fat*9||1,pp=pro*4/kc*100,pc=cb*4/kc*100,pf=fat*9/kc*100;
  return`<div class="s2-row s2-in">${head(r==='W'?'Last 7 days':r==='M'?'Last 30 days':'Last 3 months')}${seg('rn',[['W','W'],['M','M'],['3M','3M']],r,'sm')}</div>
  <div class="s2-hero s2-in s2-nh">
   <div class="s2-lines" aria-hidden="true"><svg viewBox="0 0 400 200" preserveAspectRatio="none"><path d="M-10 198C80 191 160 202 250 189S360 174 410 180"/></svg></div>
   <div class="s2-np"><div><span class="s2-eye">Avg calories</span><div class="s2-wv">${cu(cal,0)}<em>cal</em></div><span class="s2-sm">${G.cal?`Goal ${fmt(G.cal)} · within 10% on ${calHit} of ${Lg.length} day${Lg.length===1?'':'s'}`:'Per logged day'}</span></div>
    <div><span class="s2-eye">Avg protein</span><div class="s2-wv">${cu(pro,0)}<em>g</em></div><span class="s2-sm">${G.p?`Goal ${fmt(G.p)} g · hit ${pHit} of ${Lg.length} day${Lg.length===1?'':'s'}`:'Per logged day'}</span></div></div>
   <div class="s2-logd"><span>Logged <b>${Lg.length}</b> of ${n} days</span><div class="s2-dd">${F.slice(-Math.min(n,31)).map(x=>`<i class="${x.f?'on':''}${x.k===X.today?' tdy':''}" title="${fd(x.k)}"></i>`).join('')}</div></div>
  </div>
  <div class="s2-card s2-in"><div class="s2-ch">${seg('nm',Object.entries(NM).map(([k,o])=>[k,o.l]),S.met.nut,'chips')}</div><div class="s2-cv" id="s2nv"></div><div class="s2-chart" id="s2nch"></div>
   <div class="s2-key"><span><i class="bar"></i>Logged day</span><span><i class="miss"></i>Not logged</span><span><i class="ln"></i>7-day avg</span>${G[NM[S.met.nut].g]?'<span><i class="gl"></i>Goal</span>':''}</div></div>
  <div class="s2-card s2-in"><div class="s2-ch"><span class="s2-eye">Macro split</span><span class="s2-tag">avg per logged day</span></div>
   <div class="s2-mx"><i class="p" style="--w:${pp.toFixed(1)}%"></i><i class="c" style="--w:${pc.toFixed(1)}%"></i><i class="f" style="--w:${pf.toFixed(1)}%"></i></div>
   <div class="s2-mxl">${[['p','Protein',pro,pp,G.p],['c','Carbs',cb,pc,G.c],['f','Fat',fat,pf,G.f]].map(([k,l,g,pc0,gg])=>`<div><span><i class="${k}"></i>${l}</span><b>${fmt(g)}<small>g</small></b><em>${Math.round(pc0)}% of calories${gg?` · goal ${fmt(gg)} g`:''}</em></div>`).join('')}</div></div>
  ${logCard()}`};
const logCard=()=>{const t=T(),days=span(add(monday(t),-21),add(monday(t),6));let st=0;for(let k=meals(t)?t:add(t,-1);meals(k);k=add(k,-1))st++;const l28=span(add(t,-27),t).filter(k=>meals(k)).length;
  return`<div class="s2-card s2-in"><div class="s2-ch"><span class="s2-eye">Tracking consistency</span><span class="s2-tag">${st?st+'-day logging streak':'No logging streak'}</span></div>
   <div class="s2-lgrid">${['M','T','W','T','F','S','S'].map(x=>`<span class="h">${x}</span>`).join('')}${days.map(k=>{const m=meals(k),c=m?Math.min(4,m.length):0;return`<button class="s2-lc l${k>t?'f':c}${k===t?' tdy':''}" data-day="${k}" aria-label="${fd(k)}: ${m?m.length+' meals':'not logged'}">${+k.slice(8)}</button>`}).join('')}</div>
   <div class="s2-cst"><div>${cu(l28)}<span>days logged, last 28</span></div><div>${cu(Math.round(l28/28*100),0,{suf:'%'})}<span>of days tracked</span></div><div>${cu(st)}<span>logging streak</span></div></div></div>`};
const drawNut=(v,F)=>{const host=$('#s2nch',v);if(!host||!F.some(x=>x.f))return;const k=S.met.nut,o=NM[k],G=D().goals()||{},gv=G[o.g];const t0=ms(F[0].k),t1=ms(F[F.length-1].k);
  const bars=F.map(x=>({t:ms(x.k),v:x.f?x.f[k]:null,l:fd(x.k,{weekday:'short',month:'short',day:'numeric'}),k:x.k,n:x.f?x.f.n:0}));
  const line=F.map((x,i)=>{const w=F.slice(Math.max(0,i-6),i+1).filter(y=>y.f);return w.length&&x.f?{t:ms(x.k),v:sum(w.map(y=>y.f[k]))/w.length}:null}).filter(Boolean);
  const lg=bars.filter(b=>b.v!=null),avg=sum(lg.map(b=>b.v))/lg.length;$('#s2nv',v).innerHTML=`<b>${fmt(avg)} ${o.u}</b><span>avg on ${lg.length} logged day${lg.length===1?'':'s'}${gv?` · goal ${fmt(gv)}`:''}</span>`;
  const xt=[bars[0].t,bars[Math.floor(bars.length/2)].t,bars[bars.length-1].t];
  chart(host,{kind:'bar',bars:bars.map(b=>({...b,hi:gv&&(k==='cal'?Math.abs(b.v-gv)<=gv*.1:b.v>=gv*.95)})),line:line.length>1?line:[],goal:gv?{v:gv,l:'Goal'}:null,showMissing:true,tipMissing:1,x0:t0,x1:t1,h:190,bw:F.length>40?5:F.length>14?9:22,label:o.l+' per day',yfmt:fmtK,xticks:xt,
    slotX:(t,pl,iw)=>{const i=bars.findIndex(b=>b.t===t);return pl+iw/bars.length*(i+.5)},xfmt:t=>S.rng.nut==='W'?fd(key(t),{weekday:'short'}):fd(key(t)),
    tip:b=>b.v==null?`<b>Not logged</b><span>${esc(b.l)}</span>`:`<b>${fmt(b.v)} ${o.u}</b><span>${esc(b.l)} · ${b.n} meal${b.n===1?'':'s'}</span>`,vfmt:x=>fmt(x)+' '+o.u});
};

/* ---------------------------------------------------------------- sheets */
let sheetEl=null;
const closeSheet=(now)=>{if(sheetEl&&sheetEl._close)sheetEl._close(now)};
const sheet=(title,body,{full=false,foot='',onClick=null,cls='',onClose=null}={})=>{closeSheet(true);const scrim=document.createElement('div');scrim.className='sxs-scrim';const s=document.createElement('div');
  s.className='sxs'+(full?' full':'')+(cls?' '+cls:'');s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.setAttribute('aria-label',title);setTok(s);
  s.innerHTML=`<div class="grab" aria-hidden="true"></div><div class="hd"><b class="ttl">${esc(title)}</b><button class="xb" data-a="close" aria-label="Close">${I.x}</button></div><div class="bd">${body}</div>${foot?`<div class="foot">${foot}</div>`:''}`;
  document.body.append(scrim,s);requestAnimationFrame(()=>{scrim.classList.add('on');s.classList.add('on')});sheetEl=s;
  const close=(now)=>{if(s._gone)return;s._gone=1;scrim.classList.remove('on');s.classList.remove('on');setTimeout(()=>{scrim.remove();s.remove()},now||RM()?0:380);if(sheetEl===s)sheetEl=null;if(onClose)onClose()};
  s._close=close;scrim.onclick=()=>close();s.addEventListener('click',e=>{if(e.target.closest('[data-a=close]'))return close();if(onClick)onClick(e,s,close)});
  let y0=null,dy=0;s.addEventListener('touchstart',e=>{const bd=$('.bd',s);if(e.target.closest('.bd')&&bd.scrollTop>0)return;if(e.target.closest('input,select,svg.s2-svg'))return;y0=e.touches[0].clientY;dy=0;s.style.transition='none'},{passive:true});
  s.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);s.style.setProperty('--dy',dy+'px')},{passive:true});
  s.addEventListener('touchend',()=>{if(y0==null)return;s.style.transition='';s.style.setProperty('--dy','0px');if(dy>110)close();y0=null},{passive:true});
  return s};
const field=(lbl,inp)=>`<label class="s2-f"><span>${lbl}</span>${inp}</label>`;

const weighSheet=()=>{const L=weights(),last=L[L.length-1],t=T();
  const s=sheet('Log weight',`<p class="s2-sub">Same time each morning, before food, gives the cleanest trend.</p>
   <div class="s2-big-in"><input id="s2w" type="number" inputmode="decimal" step="0.1" min="50" max="700" placeholder="${last?fmt(last.w,1):'0.0'}" aria-label="Weight in lb"><span>lb</span></div>
   ${field('Date',`<input id="s2wd" type="date" value="${t}" max="${t}">`)}`,{foot:`<button class="s2-btn wide" data-a="savew">Save</button>`,
   onClick:(e,s,close)=>{if(!e.target.closest('[data-a=savew]'))return;const w=parseFloat($('#s2w',s).value),d=$('#s2wd',s).value||t;if(!(w>=50&&w<=700)){toast('Enter your weight in lb');$('#s2w',s).focus();return}if(d>t){toast('That date is in the future');return}
     D().addWeigh(d,w);haptic('ok');play('up');toast('Weigh-in saved');close();refresh()}});setTimeout(()=>{try{$('#s2w',s).focus()}catch(_){}},350)};
const goalSheet=()=>{const g=data().plan.gw;sheet('Goal weight',`<p class="s2-sub">Your goal line shows on the weight chart and sets the progress bar.</p><div class="s2-big-in"><input id="s2g" type="number" inputmode="decimal" step="0.5" min="60" max="600" value="${g||''}" placeholder="160" aria-label="Goal weight in lb"><span>lb</span></div>`,
  {foot:`<button class="s2-btn wide" data-a="saveg">Save goal</button>`,onClick:(e,s,close)=>{if(!e.target.closest('[data-a=saveg]'))return;const v=parseFloat($('#s2g',s).value);if(!(v>=60&&v<=600)){toast('Enter a goal in lb');return}D().setGoal(v);haptic('ok');toast('Goal set to '+fmt(v,1)+' lb');close();refresh()}})};
const measSheet=(k0)=>{let k=k0||'waist';const t=T();
  const draw=s=>{const m=MEAS.find(x=>x[0]===k),L=measAll().filter(x=>x.k===k);$('#s2mk',s).innerHTML=MEAS.map(([kk,l])=>`<button data-mk="${kk}" aria-pressed="${kk===k}">${l}</button>`).join('');$('#s2mu',s).textContent=m[2];
    $('#s2mv',s).placeholder=L.length?fmt(L[L.length-1].v,1):'0.0';
    $('#s2mh',s).innerHTML=L.length?`<div class="s2-chart sm" id="s2mch"></div>`+L.slice().reverse().map(x=>`<div class="s2-wr"><span>${fd(x.d,{weekday:'short',month:'short',day:'numeric'})}</span><b>${fmt(x.v,1)} ${m[2]}</b><em></em><button data-delm="${x.d}|${x.k}" aria-label="Delete">${I.x}</button></div>`).join(''):`<p class="s2-sub">No ${m[1].toLowerCase()} entries yet. Measure at the same spot each time, relaxed.</p>`;
    const h=$('#s2mch',s);if(h&&L.length)requestAnimationFrame(()=>chart(h,{kind:'line',line:L.map(x=>({t:ms(x.d),v:x.v,d:x.d})),dots:L.map(x=>({t:ms(x.d),v:x.v,d:x.d})),x0:ms(L[0].d),x1:ms(L.length>1?L[L.length-1].d:add(L[0].d,1)),h:150,min:2,minPad:.3,label:m[1],yfmt:x=>fmt(x,1),
      tip:p=>`<b>${fmt(p.v,1)} ${m[2]}</b><span>${fd(p.d)}</span>`,empty:{t:'One entry so far',b:'Add another to see the change.',ic:I.ruler}}))};
  const s=sheet('Measurements',`<div class="s2-seg chips wrap" id="s2mk"></div><div class="s2-big-in"><input id="s2mv" type="number" inputmode="decimal" step="0.1" min="1" max="200" aria-label="Value"><span id="s2mu">in</span></div>${field('Date',`<input id="s2md" type="date" value="${t}" max="${t}">`)}<div id="s2mh"></div>`,
   {full:true,foot:`<button class="s2-btn wide" data-a="savem">Save</button>`,onClick:(e,s)=>{const b=e.target.closest('[data-mk]');if(b){k=b.dataset.mk;haptic('sel');draw(s);return}
     const dm=e.target.closest('[data-delm]');if(dm){if(!dm.dataset.arm){dm.dataset.arm=1;dm.classList.add('arm');setTimeout(()=>{if(dm.isConnected){delete dm.dataset.arm;dm.classList.remove('arm')}},2600);return}const[d,kk]=dm.dataset.delm.split('|');store.set('meas',measAll().filter(x=>!(x.d===d&&x.k===kk)));draw(s);refresh();return}
     if(e.target.closest('[data-a=savem]')){const v=parseFloat($('#s2mv',s).value),d=$('#s2md',s).value||t;const m=MEAS.find(x=>x[0]===k);if(!(v>0&&v<(k==='bf'?70:200))){toast('Enter a value in '+m[2]);return}if(d>t){toast('That date is in the future');return}
       const A0=measAll().filter(x=>!(x.d===d&&x.k===k));A0.push({d,k,v:Math.round(v*10)/10});store.set('meas',A0);$('#s2mv',s).value='';haptic('ok');toast(m[1]+' saved');draw(s);refresh()}}});draw(s)};

const allLifts=()=>[...new Set([...exNames(),...(D().exercises()||[])])];
const prSheet=(n0)=>{const t=T(),opts=allLifts();
  sheet('Add a past record',`<p class="s2-sub">Add bests from before DIALED or from another app. If it beats your current record, it becomes your record.</p>
   ${field('Exercise',`<input id="s2pn" type="text" list="s2pl" maxlength="40" value="${esc(n0||'')}" placeholder="Search or type a lift" autocomplete="off"><datalist id="s2pl">${opts.map(o=>`<option value="${esc(o)}">`).join('')}</datalist>`)}
   <div class="s2-big-in"><input id="s2pw" type="number" inputmode="decimal" step="0.5" min="1" max="2000" placeholder="0" aria-label="Weight in lb"><span>lb</span></div>
   ${field('Date',`<input id="s2pd" type="date" value="${t}" max="${t}">`)}`,{foot:`<button class="s2-btn wide" data-a="savepr">Save record</button>`,
   onClick:(e,s,close)=>{if(!e.target.closest('[data-a=savepr]'))return;const n=$('#s2pn',s).value.trim(),w=parseFloat($('#s2pw',s).value),d=$('#s2pd',s).value||t;
     if(!n){toast('Name the exercise');$('#s2pn',s).focus();return}if(!(w>0&&w<2000)){toast('Enter the weight in lb');$('#s2pw',s).focus();return}if(d>t){toast('That date is in the future');return}
     const r=D().addPR(n,w,d);if(!r)return;close();refresh();if(r.best&&!r.first)celebratePR({n,w,prev:r.prev});else{haptic('ok');toast(r.first?`${n}: ${fmt(w)} lb is your first record`:`Added to ${n} history`)}}})};
const histSheet=()=>{const X=data(),names=exNames().map(n=>{const s=exSeries(n);return{n,s,best:s.length?Math.max(...s.map(x=>x.w)):0,last:s.length?s[s.length-1].d:''}}).sort((a,b)=>b.last.localeCompare(a.last));
  const list=q=>{const f=names.filter(x=>!q||x.n.toLowerCase().includes(q.toLowerCase()));return f.length?f.map(x=>`<button class="s2-exr" data-ex="${esc(x.n)}"><div><b>${esc(x.n)}</b><span>${x.s.length} session${x.s.length===1?'':'s'}${x.last?' · last '+fd(x.last):''}</span></div><div class="r"><b>${fmt(x.best)}<small>lb</small></b>${I.chev}</div></button>`).join(''):`<p class="s2-sub">${names.length?'No lifts match.':'No lift history yet. Log weights in a workout, or add a past record.'}</p>`};
  const s=sheet('Exercise history',`<div class="s2-search">${I.search}<input id="s2q" type="search" placeholder="Search exercises" autocomplete="off"></div><div id="s2exl">${list('')}</div>${Object.keys(X.prs).length?`<button class="s2-btn ghost wide danger" id="prreset">Reset all records</button>`:''}`,
   {full:true,foot:`<button class="s2-btn wide" data-a="addpr2">${I.plus}Add a past record</button>`,onClick:(e,s)=>{const r=e.target.closest('[data-ex]');if(r){exSheet(r.dataset.ex);return}if(e.target.closest('[data-a=addpr2]')){prSheet();return}
     if(e.target.id==='prreset'){setTimeout(()=>{if(!Object.keys(store.get('prs',{})).length){toast('Records reset');closeSheet();refresh()}},60)}}});
  $('#s2q',s).addEventListener('input',e=>{$('#s2exl',s).innerHTML=list(e.target.value.trim())})};
const exSheet=(n)=>{const X=data(),s0=exSeries(n),best=s0.length?Math.max(...s0.map(x=>x.w)):0,P=X.prs[n],CH=store.get('prch',{}),next=P?(CH[n]||P.w+D().prInc(n)):null;
  const recs=[];let run=0;s0.forEach(x=>{if(x.w>run){recs.push({...x,prev:run||null});run=x.w}});const prevRec=recs.length>1?recs[recs.length-2]:null;
  const first=s0[0],imp=first&&s0.length>1?best-first.w:null;
  const s=sheet(n,`<div class="s2-exh"><div><span class="s2-eye">Best</span><b>${fmt(best)}<small>lb</small></b><em>${P&&P.d?fd(P.d,{month:'short',day:'numeric',year:'numeric'}):''}</em></div>
     <div><span class="s2-eye">Previous record</span><b>${prevRec?fmt(prevRec.w):'–'}<small>${prevRec?'lb':''}</small></b><em>${prevRec?fd(prevRec.d):''}</em></div>
     <div><span class="s2-eye">Since first</span><b class="${imp>0?'good':''}">${imp==null?'–':(imp>0?'+':'')+fmt(imp)}<small>${imp==null?'':'lb'}</small></b><em>${first?fd(first.d):''}</em></div></div>
   <div class="s2-chart" id="s2exc"></div>
   ${next?`<div class="s2-next"><div><span class="s2-eye">Next attempt</span><b>${fmt(next)} lb</b></div><button class="s2-btn sm" data-pra="${esc(n)}">${I.check}I hit it</button></div>`:''}
   <div class="s2-eye s2-mt">History</div>
   <div class="s2-wl">${s0.slice().reverse().map(x=>{const isRec=recs.some(r=>r.d===x.d&&r.w===x.w);return`<div class="s2-wr"><span>${fd(x.d,{weekday:'short',month:'short',day:'numeric',year:x.d.slice(0,4)!==X.today.slice(0,4)?'numeric':undefined})}</span><b>${fmt(x.w)} lb</b><em class="${isRec?'rec':''}">${isRec?'Record':x.full?'All sets':''}</em><i></i></div>`}).join('')||'<p class="s2-sub">No sessions yet.</p>'}</div>
   ${P?`<button class="s2-btn ghost wide danger" data-prdel="${esc(n)}">Remove</button>`:''}`,
   {full:true,foot:`<button class="s2-btn wide ghost" data-a="addpr3">${I.plus}Add a past record</button>`,onClick:(e,s,close)=>{if(e.target.closest('[data-a=addpr3]')){prSheet(n);return}
     const h=e.target.closest('[data-pra]');if(h){const prev=P?P.w:0,tg=next;setTimeout(()=>{close();refresh();celebratePR({n,w:tg,prev})},80);return}
     const del=e.target.closest('[data-prdel]');if(del){setTimeout(()=>{if(!store.get('prs',{})[n]){close();refresh()}},60)}}});
  requestAnimationFrame(()=>{const h=$('#s2exc',s);if(!h)return;chart(h,{kind:'line',line:s0.map(x=>({t:ms(x.d),v:x.w,d:x.d})),dots:s0.map(x=>({t:ms(x.d),v:x.w,d:x.d})),x0:s0.length?ms(s0[0].d):ms(X.today),x1:s0.length>1?ms(s0[s0.length-1].d):ms(X.today),h:170,minPad:2.5,label:n+' progression',yfmt:x=>fmt(x),
    tip:p=>`<b>${fmt(p.v)} lb</b><span>${fd(p.d,{weekday:'short',month:'short',day:'numeric'})}</span>`,empty:{t:s0.length?'One session so far':'No sessions yet',b:'Your progression line appears after two sessions.',ic:I.db}})})};
const daySheet=k=>{const i=dayInfo(k),X=data(),u=X.unit;const lbl={full:'Goals hit',part:'Partly done',rest:'Recovery day',none:'Nothing logged',fut:'Upcoming',pre:'Before you started'}[i.state];
  const rows=[];
  rows.push(`<div class="s2-dr"><span class="s2-dri">${I.check}</span><div><b>${i.n} of ${i.cap} daily goals</b><span>${i.ok?'Counts toward your streak':i.state==='rest'?'Planned rest. Your streak rules still apply':'Hit '+(i.cap-1)+' to count the day'}</span></div></div>`);
  i.wo.forEach(w=>rows.push(`<div class="s2-dr"><span class="s2-dri">${I.db}</span><div><b>${esc(w.name)}</b><span>${w.sets} of ${w.total||'?'} sets${w.done?' · complete':''}${w.ms?' · '+fmtDur(w.ms):''}${i.vol&&i.wo.length===1?' · '+fmtK(i.vol)+' lb volume':''}</span></div></div>`));
  i.r.forEach(a=>rows.push(`<div class="s2-dr"><span class="s2-dri">${I.route}</span><div><b>${esc(a.name||'Run')}</b><span>${fmt(distU(a.km,u),2)} ${u} · ${fmtDur(a.mov)} · ${fmtPace(a.mov/Math.max(.01,distU(a.km,u)))} /${u}</span></div></div>`));
  if(i.f)rows.push(`<div class="s2-dr"><span class="s2-dri">${I.fork}</span><div><b>${i.f.n} meal${i.f.n===1?'':'s'} · ${fmt(i.f.cal)} cal</b><span>${fmt(i.f.p)} g protein · ${fmt(i.f.c)} g carbs · ${fmt(i.f.f)} g fat</span></div></div>`);
  if(i.w)rows.push(`<div class="s2-dr"><span class="s2-dri">${I.scale}</span><div><b>${fmt(i.w.w,1)} lb</b><span>Weigh-in</span></div></div>`);
  i.prs.forEach(p=>rows.push(`<div class="s2-dr rec"><span class="s2-dri">${I.trophy}</span><div><b>${esc(p.n)} · ${fmt(p.w)} lb</b><span>Personal record</span></div></div>`));
  sheet(fd(k,{weekday:'long',month:'long',day:'numeric'}),`<div class="s2-dst ${i.state}"><i></i>${lbl}</div>${k>X.today?'<p class="s2-sub">This day hasn’t happened yet.</p>':rows.join('')}`)};

/* ---------------------------------------------------------------- achievements collection */
const achSheet=()=>{const L=msAll(),d=D(),lv=d.level(),sk=d.skins(),nextSkin=sk.filter(x=>x.lvl>lv.lvl).sort((a,b)=>a.lvl-b.lvl)[0],got=L.filter(m=>m.got).length;let f='all';
  const grid=()=>Object.keys(CAT).map(c=>{const ms0=L.filter(m=>m.k===c&&(f==='all'||(f==='got'?m.got:!m.got)));if(!ms0.length)return'';const g2=L.filter(m=>m.k===c),gc=g2.filter(m=>m.got).length;
    return`<div class="s2-acat"><div class="s2-row"><span class="s2-eye">${CAT[c].n}</span><span class="s2-tag">${gc}/${g2.length}</span></div><div class="s2-agrid">${ms0.map(m=>`<button class="s2-ab big" data-badge="${esc(m.id)}">${badge(m,{size:74})}<span>${esc(m.t)}</span><em>${m.got?m.tier.r:`${m.have}/${m.n}`}</em></button>`).join('')}</div></div>`}).join('')||'<p class="s2-sub">Nothing here yet.</p>';
  const s=sheet('Achievements',`<div class="s2-alv"><div class="s2-lvx"><svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 2.5 44.5 14v24L24 49.5 3.5 38V14z"/></svg><b>${lv.lvl}</b></div>
     <div class="s2-lvi"><span class="s2-eye">Level ${lv.lvl} · ${esc(lv.title||'')}</span><div class="s2-bar"><i style="--p:${Math.min(100,(lv.cur/(lv.span||1))*100).toFixed(1)}%"></i></div><span class="s2-sm">${fmt(lv.toNext||0)} XP to Level ${lv.lvl+1}${nextSkin?` · ${esc(nextSkin.name)} skin at level ${nextSkin.lvl}`:''}</span></div>
     ${nextSkin?`<span class="s2-skw" style="--a:${nextSkin.m[1]};--b:${nextSkin.m[3]}" aria-hidden="true"></span>`:''}</div>
   <div class="s2-acount"><b>${got}</b><span>of ${L.length} earned</span></div>
   <div class="s2-seg sm" id="s2af">${[['all','All'],['got','Earned'],['lock','Locked']].map(([k,l])=>`<button data-af="${k}" aria-pressed="${k===f}">${l}</button>`).join('')}</div>
   <div id="s2ag">${grid()}</div><p class="s2-note">Medals run Bronze, Silver, Gold, Platinum and Obsidian as the target gets harder. XP still comes from the work itself.</p>`,
   {full:true,cls:'ach',onClick:(e,s)=>{const b=e.target.closest('[data-af]');if(b){f=b.dataset.af;$$('[data-af]',s).forEach(x=>x.setAttribute('aria-pressed',x===b));$('#s2ag',s).innerHTML=grid();haptic('sel');return}const bd=e.target.closest('[data-badge]');if(bd)badgeSheet(bd.dataset.badge)}})};
const badgeSheet=id=>{const m=msAll().find(x=>x.id===id);if(!m)return;
  const s=sheet(m.t,`<div class="s2-bd3"><div class="s2-tilt">${badge(m,{size:168,ring:false})}</div></div>
   <div class="s2-bdi"><span class="s2-rar t${m.ti}">${m.got?m.tier.r+' · '+m.tier.n:'Locked · '+m.tier.r}</span><p>${esc(m.p)}</p>
   ${m.got?`<span class="s2-sm">Earned ${fd(m.got,{month:'long',day:'numeric',year:'numeric'})}</span>`:`<div class="s2-bar"><i style="--p:${(m.prog*100).toFixed(1)}%"></i></div><span class="s2-sm">${m.have} of ${m.n} · ${esc(m.cat.n)}</span>`}</div>`,{cls:'bdg'});
  const tl=$('.s2-tilt',s);const mv=e=>{if(RM())return;const r=tl.getBoundingClientRect(),x=((e.clientX-r.left)/r.width-.5),y=((e.clientY-r.top)/r.height-.5);tl.style.setProperty('--rx',(-y*22).toFixed(1)+'deg');tl.style.setProperty('--ry',(x*26).toFixed(1)+'deg');tl.style.setProperty('--sx',(x*100+50).toFixed(0)+'%')};
  tl.addEventListener('pointermove',mv);tl.addEventListener('pointerleave',()=>{tl.style.setProperty('--rx','0deg');tl.style.setProperty('--ry','0deg')})};

/* ---------------------------------------------------------------- overlays: records, medals, recap */
let ovEl=null;
const overlay=(html,cls,ms0)=>{if(ovEl)ovEl.remove();const o=document.createElement('div');o.className='sxo '+cls;o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');setTok(o);o.innerHTML=html;document.body.appendChild(o);ovEl=o;
  requestAnimationFrame(()=>o.classList.add('on'));const close=()=>{o.classList.remove('on');o.classList.add('off');setTimeout(()=>o.remove(),RM()?0:320);if(ovEl===o)ovEl=null};o._close=close;
  o.addEventListener('click',e=>{if(e.target.closest('[data-a=ovclose]')||e.target===o)close()});if(ms0)o._t=setTimeout(close,ms0);return o};
const sparks=n=>Array.from({length:n},(_,i)=>`<i style="--a:${(i*360/n+Math.random()*14).toFixed(0)}deg;--d:${(90+Math.random()*120).toFixed(0)}px;--t:${(.5+Math.random()*.5).toFixed(2)}s;--s:${(3+Math.random()*4).toFixed(1)}px"></i>`).join('');
const celebratePR=({n,w,prev})=>{haptic('heavy');play('win');const up=prev?w-prev:null;
  const o=overlay(`<div class="sxo-in"><div class="sxo-burst" aria-hidden="true">${sparks(RM()?0:26)}</div><div class="sxo-rays" aria-hidden="true"></div>
   <span class="s2-eye">New personal record</span><div class="sxo-ic">${I.trophy}</div><b class="sxo-w"><span data-cu="${w}" data-dp="${w%1?1:0}">${fmt(w,w%1?1:0)}</span><small>lb</small></b><div class="sxo-n">${esc(n)}</div>
   ${up?`<div class="sxo-up">${I.up}+${fmt(up,up%1?1:0)} lb over ${fmt(prev,prev%1?1:0)}</div>`:''}<button class="s2-btn" data-a="ovclose">Keep going</button></div>`,'pr');
  setTimeout(()=>countUp(o),RM()?0:380)};
const unlockMedal=(m,more)=>{haptic('ok');play('win');overlay(`<div class="sxo-in"><div class="sxo-burst" aria-hidden="true">${sparks(RM()?0:22)}</div><span class="s2-eye">Achievement unlocked</span><div class="sxo-medal">${badge(m,{size:150,ring:false})}</div>
   <b class="sxo-t">${esc(m.t)}</b><span class="s2-rar t${m.ti}">${m.tier.r} · ${m.tier.n}</span><p>${esc(m.p)}</p>${more?`<span class="s2-sm">+${more} more added to your collection</span>`:''}<div class="sxo-act"><button class="s2-btn ghost" data-a="ovach">View collection</button><button class="s2-btn" data-a="ovclose">Nice</button></div></div>`,'medal')
  .addEventListener('click',e=>{if(e.target.closest('[data-a=ovach]')){ovEl&&ovEl._close();achSheet()}})};
const checkNew=()=>{try{const L=msAll(),got=L.filter(m=>m.got);let seen=store.get('sx2seen',null);if(!Array.isArray(seen)){store.set('sx2seen',got.map(m=>m.id));return}
  const fresh=got.filter(m=>!seen.includes(m.id));if(fresh.length){store.set('sx2seen',got.map(m=>m.id));const top=fresh.sort((a,b)=>b.ti-a.ti||b.n-a.n)[0];setTimeout(()=>unlockMedal(top,fresh.length-1),500)}}catch(_){}};

/* weekly recap */
const recapData=wk=>{const t=T(),end=add(wk,6)<t?add(wk,6):t,days=span(wk,end),pd=span(add(wk,-7),add(wk,-7+days.length-1));return{wk,end,full:add(wk,6)<t,M:metrics(days),P:metrics(pd),days:days.length}};
const recap=wk=>{const R=recapData(wk),M=R.M,P=R.P,u=data().unit;haptic('med');
  const items=[['Workouts',M.woDone,P.woDone,fmt],['Records',M.prs,P.prs,fmt],['Training',M.timeMs,P.timeMs,v=>fmtDur(v)],['Distance',M.dist,P.dist,v=>fmt(v,1)+' '+u],['XP earned',M.xp,P.xp,fmtK],['Goal days',M.goalDays,P.goalDays,v=>v+'/'+R.days]];
  const o=overlay(`<div class="sxo-rc"><div class="sxo-glow" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="none"><path d="M-20 190C90 120 170 280 280 200S420 90 440 120"/><path class="b" d="M-20 600C90 540 180 690 290 620S410 520 440 560"/></svg></div>
   <button class="xb" data-a="ovclose" aria-label="Close">${I.x}</button>
   <div class="rc1"><span class="s2-eye">${R.full?'Weekly recap':'Week so far'} · ${fd(R.wk)} – ${fd(R.end)}</span><b class="rct">Week ${isoWeek(R.wk)}<br>DIALED</b></div>
   <div class="rc2"><span class="rcbig" data-cu="${M.woDone}">0</span><span class="rcl">workout${M.woDone===1?'':'s'} completed</span>${P.woDone||M.woDone?`<span class="rccmp">${delta(M.woDone,P.woDone,{abs:1})} vs the week before</span>`:''}</div>
   <div class="rc3">${items.slice(1).map(([l,a,b,f],i)=>`<div style="--i:${i}"><span>${l}</span><b>${f(a)}</b>${delta(a,b,l==='Training'?{abs:1,f:fmtDur}:{})}</div>`).join('')}</div>
   <div class="rc4"><button class="s2-btn ghost" data-a="ovclose">Done</button><button class="s2-btn" data-a="story">${I.share}Share story</button></div></div>`,'recap');
  setTimeout(()=>countUp($('.rc2',o)),RM()?0:900);
  o.addEventListener('click',e=>{if(e.target.closest('[data-a=story]'))story(R)})};

/* 9:16 Instagram Story, drawn on a canvas in the equipped skin */
const story=async R=>{const t=skinTok(),st=t.light?MONO_D:t.st,u=data().unit,M=R.M,P=R.P;try{await Promise.all([document.fonts.load('400 120px DialedDisplay'),document.fonts.load('600 40px "Fira Sans"'),document.fonts.load('400 40px "Fira Sans"')])}catch(_){}
  const c=document.createElement('canvas');c.width=1080;c.height=1920;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,1920);g.addColorStop(0,'#0A0B0E');g.addColorStop(1,'#050608');x.fillStyle=g;x.fillRect(0,0,1080,1920);
  const glow=(y,amp,col,w,bl)=>{x.save();x.strokeStyle=col;x.lineWidth=w;x.shadowColor=col;x.shadowBlur=bl;x.beginPath();x.moveTo(-40,y);x.bezierCurveTo(260,y-amp,520,y+amp*1.4,760,y-amp*.3);x.bezierCurveTo(900,y-amp,1000,y-amp*.6,1120,y-amp*.2);x.stroke();x.restore()};
  const rgb=getComputedStyle(document.documentElement).getPropertyValue('--lvg').trim()||'255,255,255';
  glow(470,120,`rgba(${rgb},.9)`,4,40);glow(500,90,`rgba(${rgb},.35)`,2,0);glow(1460,110,`rgba(${rgb},.7)`,3,34);
  const rad=x.createRadialGradient(150,200,0,150,200,900);rad.addColorStop(0,`rgba(${rgb},.16)`);rad.addColorStop(1,`rgba(${rgb},0)`);x.fillStyle=rad;x.fillRect(0,0,1080,1920);
  const metal=(x0,y0,x1,y1)=>{const m=x.createLinearGradient(x0,y0,x1,y1);m.addColorStop(0,st[0]);m.addColorStop(.35,st[1]);m.addColorStop(.6,st[3]);m.addColorStop(.8,st[2]);m.addColorStop(1,st[1]);return m};
  x.textBaseline='alphabetic';x.fillStyle=metal(80,120,560,200);x.font='400 76px DialedDisplay';x.fillText('DIALED',80,180);
  x.fillStyle='rgba(255,255,255,.6)';x.font='600 34px "Fira Sans"';x.fillText((R.full?'WEEKLY RECAP':'WEEK SO FAR')+'  ·  '+fd(R.wk).toUpperCase()+' – '+fd(R.end).toUpperCase(),80,250);
  x.fillStyle='#fff';x.font='400 190px DialedDisplay';x.fillText('WEEK '+isoWeek(R.wk),74,640);
  x.fillStyle=metal(80,700,900,980);x.font='400 380px DialedDisplay';x.fillText(String(M.woDone),70,1040);
  const ww=x.measureText(String(M.woDone)).width;x.fillStyle='rgba(255,255,255,.85)';x.font='600 46px "Fira Sans"';x.fillText(M.woDone===1?'WORKOUT':'WORKOUTS',96+ww,920);x.fillStyle='rgba(255,255,255,.5)';x.font='400 40px "Fira Sans"';x.fillText('COMPLETED',96+ww,976);
  const cells=[['RECORDS',fmt(M.prs),M.prs-P.prs],['TRAINING',fmtDur(M.timeMs),null],['DISTANCE',fmt(M.dist,1)+' '+u.toUpperCase(),null],['XP EARNED',fmtK(M.xp),M.xp-P.xp]];
  cells.forEach(([l,v,dl],i)=>{const cx=80+(i%2)*470,cy=1140+Math.floor(i/2)*230;x.strokeStyle='rgba(255,255,255,.1)';x.lineWidth=2;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+420,cy);x.stroke();
    x.fillStyle='rgba(255,255,255,.5)';x.font='600 30px "Fira Sans"';x.fillText(l,cx,cy+56);x.fillStyle='#fff';x.font='400 104px DialedDisplay';x.fillText(v,cx,cy+170);
    if(dl){x.fillStyle=dl>0?'#30D158':'rgba(255,255,255,.45)';x.font='600 30px "Fira Sans"';x.textAlign='right';x.fillText((dl>0?'▲ +':'▼ −')+fmtK(Math.abs(dl)),cx+420,cy+56);x.textAlign='left'}});
  const gd=R.days?Math.round(M.goalDays/R.days*100):0;x.fillStyle='rgba(255,255,255,.08)';x.fillRect(80,1660,920,10);x.fillStyle=metal(80,1660,1000,1670);x.shadowColor=`rgba(${rgb},.8)`;x.shadowBlur=18;x.fillRect(80,1660,920*gd/100,10);x.shadowBlur=0;
  x.fillStyle='rgba(255,255,255,.6)';x.font='600 30px "Fira Sans"';x.fillText(`${M.goalDays} OF ${R.days} DAYS DIALED IN`,80,1630);x.textAlign='right';x.fillText(gd+'%',1000,1630);x.textAlign='left';
  x.fillStyle='rgba(255,255,255,.4)';x.font='600 28px "Fira Sans"';x.fillText('TRACKED WITH DIALED'+(t.name!=='DIALED'&&t.name!=='Color'?'  ·  '+t.name.toUpperCase()+' SKIN':''),80,1800);
  const url=c.toDataURL('image/png'),b64=url.split(',')[1],fname='dialed-week-'+isoWeek(R.wk)+'.png';
  try{const C=window.Capacitor;if(C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.Filesystem&&C.Plugins.Share){const w=await C.Plugins.Filesystem.writeFile({path:fname,data:b64,directory:'CACHE'});await C.Plugins.Share.share({title:'My DIALED week',files:[w.uri],dialogTitle:'Share your week'});return}}catch(e){if(/cancel/i.test(String(e&&e.message)))return}
  try{const blob=await (await fetch(url)).blob(),file=new File([blob],fname,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'My DIALED week'});return}}catch(e){if(e&&e.name==='AbortError')return}
  sheet('Your story',`<img class="s2-story" src="${url}" alt="Week ${isoWeek(R.wk)} recap story"><p class="s2-sub">Press and hold the image to save it, then add it to your Instagram Story.</p>`,{full:true,foot:`<a class="s2-btn wide" href="${url}" download="${fname}">${I.share}Save image</a>`})};

/* ---------------------------------------------------------------- events */
let lastTouch=0;
function onClick(e){lastTouch=Date.now();const t=e.target;const b=t.closest('button,[data-day],summary');if(!b||!root.contains(b))return;const ds=b.dataset;
  if(ds.tab)return go(ds.tab);
  if(ds.cmp){S.cmp=ds.cmp;saveS();haptic('sel');return soft()}
  if(ds.met){if(S.ovMet===ds.met)return;S.ovMet=ds.met;haptic('sel');$$('.s2-tile',root).forEach(x=>x.classList.toggle('sel',x===b));const v=$('.s2-view',root);const eye=$('#s2ovc .s2-eye',v);if(eye)eye.textContent=TILES[S.ovMet].l+' · last 8 weeks';drawOvChart(v,monday(T()));return}
  if(ds.rb){S.rng.body=ds.rb;saveS();haptic('sel');pressed(b);return drawWeight($('.s2-view',root))}
  if(ds.rt){S.rng.train=ds.rt;saveS();haptic('sel');return soft()}
  if(ds.tm){S.met.train=ds.tm;saveS();haptic('sel');pressed(b);return drawTrain($('.s2-view',root),rangeDays(S.rng.train,firstTrainDay()))}
  if(ds.rn){S.rng.nut=ds.rn;saveS();haptic('sel');return soft()}
  if(ds.nm){S.met.nut=ds.nm;saveS();haptic('sel');return soft()}
  if(ds.day)return daySheet(ds.day);
  if(ds.badge)return badgeSheet(ds.badge);
  if(ds.meas)return measSheet(ds.meas);
  if(ds.ex)return exSheet(ds.ex);
  if(ds.delw){if(!ds.arm){ds.arm=1;b.classList.add('arm');haptic('light');setTimeout(()=>{if(b.isConnected){delete b.dataset.arm;b.classList.remove('arm')}},2600);return}D().delWeigh(ds.delw);toast('Weigh-in deleted');return refresh()}
  const a=ds.a;if(!a)return;
  if(a==='more'){S.more=!S.more;haptic('sel');const m=$('.s2-more',root);m.hidden=!S.more;m.classList.toggle('on',S.more);b.setAttribute('aria-expanded',S.more);b.firstChild.textContent=S.more?'Show less':'All 8 stats';if(S.more)countUp(m);return}
  if(a==='recap')return recap(ds.wk);
  if(a==='ach')return achSheet();
  if(a==='weigh')return weighSheet();
  if(a==='goal')return goalSheet();
  if(a==='meas')return measSheet();
  if(a==='addpr')return prSheet();
  if(a==='exh')return histSheet();
  if(a==='run')return A().goTab&&(A().goTab('train'),setTimeout(()=>{const r=document.querySelector('[data-tm=run]');if(r)r.click()},250));
  if(a==='train')return A().goTab&&A().goTab('train');
  if(a==='food')return A().goTab&&A().goTab('meals');
}
const pressed=b=>{const g=b.parentElement;$$('button',g).forEach(x=>x.setAttribute('aria-pressed',x===b))};
/* re-render the open section in place: charts keep their last drawing so they morph */
const soft=()=>{if(!root)return;const v=$('.s2-view',root),keep={};$$('.s2-chart[id]',v).forEach(h=>{if(h._prev)keep[h.id]=h._prev});
  applySkin();bid=0;const html=S.tab==='ov'?vOverview():S.tab==='body'?vBody():S.tab==='train'?vTrain():vNut();
  /* nothing changed since the last draw: keep what's on screen (no relayout, no redraw) */
  if(html===lastHtml&&v.childElementCount){requestAnimationFrame(()=>navInd());return}lastHtml=html;v.className='s2-view s2-v-'+S.tab;v.innerHTML=html;
  $$('.s2-in',v).forEach(el=>el.classList.add('s2-now'));Object.entries(keep).forEach(([id,p])=>{const h=$('#'+id,v);if(h)h._prev=p});
  requestAnimationFrame(()=>{navInd();after(v);countUp(v)})};
const refresh=()=>{_sig='';_cache=null;soft()};

/* ---------------------------------------------------------------- lifecycle */
const isOn=()=>document.documentElement.classList.contains('sx2tab');
let watching=false;
const onShow=()=>{if(!mount())return;_sig='';try{const found=D().scanPRs();if(found&&found.length){refresh();setTimeout(()=>celebratePR(found[found.length-1]),400)}}catch(_){}
  if(S.fresh){S.fresh=false;render(true)}else soft();setTimeout(checkNew,600)};
const tabWatch=()=>{if(watching)return;watching=true;let was=false;const upd=()=>{const b=document.querySelector('nav [data-t][aria-selected=true]'),on=!!b&&b.dataset.t==='log';document.documentElement.classList.toggle('sx2tab',on);if(on&&!was)onShow();was=on};
  const nav=document.querySelector('nav');if(nav)new MutationObserver(upd).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-selected']});upd();
  new MutationObserver(()=>{if(applySkin()&&root&&isOn()){/* gradients follow the CSS vars; badges and story read the new metal on next draw */}}).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-skin','data-theme','style']});
  window.addEventListener('resize',()=>{clearTimeout(window.__sx2rz);window.__sx2rz=setTimeout(()=>{if(root&&isOn())soft()},250)});
  setInterval(()=>{if(!root||!isOn()||document.hidden||sheetEl||ovEl||Date.now()-lastTouch<4000)return;const s=sigNow();if(s!==_sig)refresh()},2500);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&root&&isOn())setTimeout(()=>{if(!sheetEl&&!ovEl)refresh()},300)})};
const boot=()=>{if(!D()||!document.getElementById('log')){setTimeout(boot,300);return}mount();tabWatch()};
window.SX2={weigh:()=>{if(!mount())return false;weighSheet();return true},pr:p=>celebratePR(p),recap:wk=>recap(wk||monday(add(T(),-7))),refresh:()=>refresh(),go,_data:()=>data(),_metrics:metrics,_dayInfo:dayInfo};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

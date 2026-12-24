/* DIALED welcome: the one-time cinematic that plays after a subscription is verified.
   One pre-mixed track (narration + original score) is the master clock; every scene is a pure
   function of that clock, so visuals stay locked to the voice even after a stall or a seek.
   Anything going wrong ends it and hands straight over to the app: it never blocks access. */
(function(){
'use strict';
const SRC='welcome/welcome.mp3', VO=1.5, END=45.0, LEN=48.0;
let A=null, live=false;
const aud=()=>{if(!A){A=new Audio();A.preload='auto';A.setAttribute('playsinline','');A.src=SRC}return A};
const store={get:(k,d)=>{try{const v=localStorage.getItem('dw_'+k);return v==null?d:v==='1'}catch(_){return d}},set:(k,v)=>{try{localStorage.setItem('dw_'+k,v?'1':'0')}catch(_){}}};
function preload(){try{aud().load()}catch(_){}}
/* call inside a tap (the purchase button) so iOS and browsers let the audio start later without a second tap */
function prime(){try{const a=aud();if(live)return;a.muted=true;const p=a.play();if(p&&p.then)p.then(()=>{if(!live){a.pause();try{a.currentTime=0}catch(_){}}a.muted=!store.get('snd',true)}).catch(()=>{a.muted=!store.get('snd',true)})}catch(_){}}

/* narration lines, in track time (voice starts at VO seconds) */
const CAP=[[0.11,1.73,'Welcome… to Dialed.',1],[2.03,4.57,'A new chapter in your life begins here.'],[4.99,7.69,'A place where your ambitions become actions.'],
[7.91,9.82,'Where your progress has purpose.'],[10.03,14.45,'And where becoming the best version of yourself is no longer just an idea.'],
[14.76,15.73,'Your training.'],[15.9,16.71,'Your nutrition.'],[16.8,17.97,'Your recovery.'],[18.05,19.42,'Your everyday habits.'],
[19.6,21.33,'Everything working together.'],[21.58,23.37,'Everything in one place.'],[23.77,24.95,'Built around you.'],
[25.31,26.81,'Every step you take,'],[26.98,29.15,'every milestone you reach,'],[29.25,31.25,'every promise you keep to yourself'],[31.25,33.77,'brings you closer to the person you want to become.'],
[34.23,35.78,'This is more than a fitness app.',1],[36.21,38.02,'This is your new standard.',1],[38.32,40.97,'Welcome to the next version of you.',1],[41.45,42.97,'Welcome to Dialed.',1]]
 .map(c=>[c[0]+VO,c[1]+VO+0.25,c[2],c[3]]);
/* haptics on the beats that matter */
const HAP=[[1.61,'l'],[2.46,'m'],[3.53,'l'],[6.49,'l'],[9.41,'l'],[16.26,'t'],[17.4,'t'],[18.3,'t'],[19.55,'t'],[21.1,'m'],[25.27,'l'],[26.81,'t'],[28.48,'t'],[30.75,'t'],[37.71,'h'],[39.82,'l'],[42.95,'s']];

/* the scenes were authored on a reference read; this maps the narrator's actual timing onto them
   (pairs: [this recording's phrase time, scene time]), so every cut still lands on its word */
const TW_P=[[0,0]];
const TW=t=>{if(t<=VO)return t;const v=t-VO;for(let i=1;i<TW_P.length;i++){const p=TW_P[i-1],q=TW_P[i];if(v<=q[0])return VO+p[1]+(v-p[0])*(q[1]-p[1])/(q[0]-p[0])}const l=TW_P[TW_P.length-1];return VO+v-(l[0]-l[1])};
const cl=x=>x<0?0:x>1?1:x, eio=x=>(x=cl(x),x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2), eo=x=>1-Math.pow(1-cl(x),3);
const win=(t,a,b,fi,fo)=>Math.min(eio((t-a)/fi),eio((b-t)/fo));
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function wordmark(id){let s='';try{s=(window.DialedApp&&window.DialedApp.brandSvg&&window.DialedApp.brandSvg('wmono'))||''}catch(_){}
 if(!s)return `<div class="dw-big dw-chrome" style="font-style:italic">DIALED</div>`;
 s=s.replace(/id="([^"]+)"/g,`id="${id}$1"`).replace(/url\(#([^)]+)\)/g,`url(#${id}$1)`).replace(/fill="#ffffff"/gi,`fill="url(#${id}chr)"`)
  .replace('<defs>',`<defs><linearGradient id="${id}chr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".32" stop-color="#F1F2F4"/><stop offset=".48" stop-color="#B4B9C2"/><stop offset=".54" stop-color="#6E737C"/><stop offset=".68" stop-color="#D3D6DC"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>`);
 return s}

function sheenMask(){let s='';try{s=(window.DialedApp&&window.DialedApp.brandSvg&&window.DialedApp.brandSvg('wmono'))||''}catch(_){}
 if(!s)return '';if(!/xmlns=/.test(s))s=s.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"');s=s.replace(/aria-hidden="true"/,'');
 const u='url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s).replace(/'/g,'%27')+'")';return `-webkit-mask:${u} center/100% 100% no-repeat;mask:${u} center/100% 100% no-repeat;`}

/* a live copy of one of the app's own screens (header + tab + tab bar), exactly as this user's app looks right now */
function appView(tab,title){try{
 const sec=document.getElementById(tab);if(!sec||sec.closest('#dw'))return null;
 const hd=document.querySelector('body > header'),nav=document.querySelector('body > nav'),bs=getComputedStyle(document.body);
 const v=document.createElement('div');v.className='dw-app';v.setAttribute('aria-hidden','true');try{v.inert=true}catch(_){}
 v.style.cssText=`position:absolute;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;overflow:hidden;background:${bs.backgroundColor||'#000'};font-family:${bs.fontFamily};color:${bs.color};font-size:${bs.fontSize};line-height:${bs.lineHeight};transform-origin:0 0;pointer-events:none;text-align:left`;
 if(hd){const h=hd.cloneNode(true);const tt=h.querySelector('#fltitle');if(tt)tt.textContent=title;v.appendChild(h)}
 const m=document.createElement('main');m.className='wrap';const c=sec.cloneNode(true);c.classList.add('on');c.style.animation='none';c.style.display='block';m.appendChild(c);v.appendChild(m);
 const a=sec.querySelectorAll('canvas'),b=c.querySelectorAll('canvas');b.forEach((k,i)=>{try{k.width=a[i].width;k.height=a[i].height;k.getContext('2d').drawImage(a[i],0,0)}catch(_){}});
 if(nav){const n=nav.cloneNode(true);n.querySelectorAll('[data-t]').forEach(x=>x.setAttribute('aria-selected',x.dataset.t===tab?'true':'false'));
  const ob=[...nav.querySelectorAll('[data-t]')],i=ob.findIndex(x=>x.dataset.t===tab),lens=n.querySelector('.glens');
  /* the app styles its tab bar as body>nav, which the copy is not, so carry the look over inline */
  const on=nav.querySelector('[aria-selected=true]'),off=nav.querySelector('[data-t]:not([aria-selected=true])');
  const look=e=>{if(!e)return '';const c=getComputedStyle(e);return `background:${c.background};color:${c.color};border-radius:${c.borderRadius};box-shadow:${c.boxShadow};`};
  let L1=look(on);const L0=look(off);if(!on||/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(on).backgroundColor))L1='background:#fff;color:#000;border-radius:18px;';n.querySelectorAll('[data-t]').forEach(x=>{(x.dataset.t===tab?L1:L0).split(';').forEach(d=>{const k=d.indexOf(':');if(k>0)x.style.setProperty(d.slice(0,k).trim(),d.slice(k+1).trim(),'important')})});
  const nc=getComputedStyle(nav);n.style.cssText+=`position:absolute;left:${nc.left};right:${nc.right};bottom:${nc.bottom};z-index:5`;
  v.appendChild(n)}
 return v}catch(_){return null}}
function play(o){o=o||{};
 const done=typeof o.onDone==='function'?o.onDone:()=>{};
 let ended=false;const end=()=>{if(ended)return;ended=true;live=false;try{cleanup()}catch(_){}try{done()}catch(_){}};
 try{return run(o,end)}catch(e){end();return {stop:end}}
 function cleanup(){}
}

function run(o,end){
 const rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches), M=rm?0:1;
 const P=o.plan||{};
 const name=(o.name||'').trim().split(/\s+/)[0]||'';
 const goal=o.goal||'Your goal';
 const days=+P.days||0,kcal=+o.kcal||0,prot=+o.protein||0,steps=+o.steps||10000,cw=+P.cw||0,gw=+P.gw||0;
 const date=new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
 const fmt=n=>Math.round(n).toLocaleString('en-US');
 const hap=k=>{if(o.haptics===false)return;try{const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;
  if(H){if(k==='t')H.impact({style:'LIGHT'});else if(k==='l')H.impact({style:'LIGHT'});else if(k==='m')H.impact({style:'MEDIUM'});else if(k==='h')H.impact({style:'HEAVY'});else H.notification({type:'SUCCESS'})}
  else if(navigator.vibrate)navigator.vibrate(k==='t'?6:k==='l'?9:k==='m'?14:k==='h'?24:[18,40,12])}catch(_){}};

 const ex=(P.W&&Object.values(P.W)[0])||[['Barbell bench press',4,5],['Barbell row',4,5],['Overhead press',3,'8–12']];
 const exName=(P.W&&Object.keys(P.W)[0])||'Day 1';
 const SM=sheenMask();
 const el=document.createElement('div');el.id='dw';el.setAttribute('role','dialog');el.setAttribute('aria-label','Welcome to DIALED');
 const ring=(r,w,c,k)=>`<circle cx="120" cy="120" r="${r}" stroke="#1C1C20" stroke-width="${w}"/><circle data-r="${k}" cx="120" cy="120" r="${r}" stroke="${c}" stroke-width="${w}" transform="rotate(-90 120 120)" stroke-dasharray="${(2*Math.PI*r).toFixed(1)}" stroke-dashoffset="${(2*Math.PI*r).toFixed(1)}"/>`;
 const gY=(cw&&gw)?(gw<cw?[40,150]:[150,40]):[150,40];
 const gPath=`M10 ${gY[0]} C 120 ${gY[0]}, 150 ${(gY[0]+gY[1])/2+(gY[1]>gY[0]?-30:30)}, 230 ${(gY[0]+gY[1])/2} S 330 ${gY[1]}, 410 ${gY[1]}`;
 el.innerHTML=`<canvas class="dw-cv" aria-hidden="true"></canvas>
<div class="dw-line" data-k="line"></div>
<div class="dw-s" data-k="A"><div class="dw-mark">${wordmark('dwa')}<i class="dw-sheen" style='${SM}'></i></div></div>
<div class="dw-s" data-k="B"><div class="dw-k" style="margin-bottom:16px">Chapter one</div><div class="dw-big dw-chrome">${esc(date)}</div>${name?`<div class="dw-sm" style="margin-top:14px">${esc(name)}</div>`:''}</div>
<div class="dw-s" data-k="C"><div class="dw-k" style="margin-bottom:16px">Your goal</div><div class="dw-big dw-chrome">${esc(goal)}</div><div class="dw-sm" data-k="C2" style="margin-top:16px;opacity:0">${[days?days+' workouts a week':'',kcal?fmt(kcal)+' calories a day':'',prot?prot+' g protein':''].filter(Boolean).join('  ·  ')}</div></div>
<div class="dw-s" data-k="D"><svg class="dw-ring" viewBox="0 0 240 240" aria-hidden="true">${ring(104,16,'#FFFFFF',0)}${ring(82,16,'#C9CCD2',1)}${ring(60,16,'#8B9099',2)}</svg></div>
<div class="dw-s" data-k="E"><svg class="dw-graph" viewBox="0 0 420 190" aria-hidden="true"><path d="M10 170H410" stroke="#1C1C20"/><path data-g="0" d="${gPath}" fill="none" stroke="#5A5E66" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/><path data-g="1" d="${gPath}" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/><circle data-g="2" cx="410" cy="${gY[1]}" r="6" fill="#fff"/></svg>
 <div style="display:flex;justify-content:space-between;width:min(86vw,420px);margin-top:16px"><div class="dw-sm" style="text-align:left">Today${cw?`<br><b style="color:#fff">${cw} lb</b>`:''}</div><div class="dw-sm" data-k="E2" style="text-align:right;opacity:0">Your best${gw?`<br><b style="color:#fff">${gw} lb</b>`:''}</div></div></div>
<div class="dw-s" data-k="F"><div class="dw-stack">
 <div class="dw-card" data-c="0"><h4>Training · ${esc(exName)}</h4>${ex.slice(0,4).map((e,i)=>`<div class="dw-row"><span>${esc(e[0])}</span><span class="dw-dots">${Array.from({length:Math.min(4,+e[1]||3)},(_,j)=>`<i class="${i===0||(i===1&&j<2)?'f':''}"></i>`).join('')}</span></div>`).join('')}</div>
 <div class="dw-card" data-c="1"><h4>Nutrition</h4><div class="dw-num">${fmt(kcal||2200)}</div><div class="dw-sm" style="text-align:left;margin-top:4px">calories a day</div><div class="dw-mac"><div><b>${prot||160} g</b>protein<div class="dw-bar"><i style="width:68%"></i></div></div><div><b>${Math.round((kcal||2200)*.4/4)} g</b>carbs<div class="dw-bar"><i style="width:52%"></i></div></div><div><b>${Math.round((kcal||2200)*.25/9)} g</b>fat<div class="dw-bar"><i style="width:44%"></i></div></div></div></div>
 <div class="dw-card" data-c="2"><h4>Recovery</h4><div class="dw-num">7h 42m</div><div class="dw-sm" style="text-align:left;margin-top:4px">sleep last night · rest day Sunday</div><div class="dw-sleep">${[52,70,44,86,64,92,78].map(h=>`<i style="height:${h}%"></i>`).join('')}</div></div>
 <div class="dw-card" data-c="3"><h4>Everyday habits</h4><div class="dw-row"><span>Steps</span><em>${fmt(steps*.84)} / ${fmt(steps)}</em></div><div class="dw-bar"><i style="width:84%"></i></div><div class="dw-row" style="margin-top:10px"><span>Water</span><em>6 / 8 glasses</em></div><div class="dw-bar"><i style="width:75%"></i></div><div class="dw-row" style="margin-top:10px"><span>Streak</span><em>Day 1</em></div></div>
</div></div>
<div class="dw-s" data-k="G"><div class="dw-phone"><div class="dw-scr"><div class="dw-k">Today</div>
 <div style="position:relative;height:50px"><div class="dw-hi" data-k="G1" style="position:absolute">Your day,<br>all in one place.</div><div class="dw-hi" data-k="G2" style="position:absolute;opacity:0">${name?`Built for you,<br>${esc(name)}.`:'Built around<br>you.'}</div></div>
 <div class="dw-tile" data-t="0"><div class="dw-tr"><svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="#222" stroke-width="4"/><circle cx="17" cy="17" r="14" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="88" stroke-dashoffset="30" transform="rotate(-90 17 17)" stroke-linecap="round"/></svg><div><b>${fmt(kcal||2200)} cal</b><span>${prot||160} g protein</span></div></div></div>
 <div class="dw-tile" data-t="1"><b>${esc(exName)}</b><span>${ex.length} exercises · ready</span></div>
 <div class="dw-tile" data-t="2"><b>Morning run</b><span>5.0 km · easy pace</span></div>
 <div class="dw-tile" data-t="3"><b>${fmt(steps)} steps</b><span>8 glasses of water</span></div>
</div></div></div>
<div class="dw-s" data-k="H"><svg class="dw-route" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g data-k="H1"><g stroke="#141416" stroke-width="1">${Array.from({length:12},(_,i)=>`<path d="M${i*36} 0V800"/><path d="M0 ${i*72}H400"/>`).join('')}</g>
 <path data-k="rt0" d="M60 760 C 90 640, 300 660, 300 540 S 80 450, 110 340 S 330 260, 300 160 S 180 70, 200 40" fill="none" stroke="#2A2A2F" stroke-width="3" stroke-linecap="round"/>
 <path data-k="rt" d="M60 760 C 90 640, 300 660, 300 540 S 80 450, 110 340 S 330 260, 300 160 S 180 70, 200 40" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
 <circle data-m="0" cx="300" cy="540" r="7" fill="#fff"/><circle data-m="1" cx="110" cy="340" r="7" fill="#fff"/><circle data-m="2" cx="300" cy="160" r="7" fill="#fff"/><circle data-k="rh" r="5" fill="#fff"/></g></svg>
 <div style="position:absolute;left:0;right:0;top:0;height:34%;background:linear-gradient(#000 50%,transparent)"></div><div class="dw-stat"><div data-st="0"><b data-v="0">0</b><span>Steps</span></div><div data-st="1"><b data-v="1">0</b><span>Milestones</span></div><div data-st="2"><b data-v="2">Day 1</b><span>Streak</span></div></div></div>
<div class="dw-s" data-k="I"><div class="dw-mid" style="color:#E5E5EA">More than a fitness app.</div></div>
<div class="dw-s" data-k="J"><div class="dw-big dw-chrome">Your new<br>standard.</div></div>
<div class="dw-s" data-k="K">${name?`<div class="dw-k" style="margin-bottom:16px">${esc(name)}</div>`:''}<div class="dw-big dw-chrome">The next<br>version of you.</div></div>
<div class="dw-s" data-k="L"><div class="dw-mark" style="width:min(72vw,340px)">${wordmark('dwl')}<i class="dw-sheen" data-k="L1" style='${SM}'></i></div></div>
<div class="dw-cap" aria-live="polite"></div><div class="dw-tap">Tap for sound</div>
<div class="dw-ui"><button data-a="cc" aria-label="Captions" aria-pressed="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.5a2 2 0 1 0 0 3M16.5 10.5a2 2 0 1 0 0 3"/></svg></button><button data-a="snd" aria-label="Sound" aria-pressed="true"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path data-w d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button><button data-a="skip">Skip</button></div>
<button class="dw-go" type="button">Begin your journey</button>`;
 document.body.appendChild(el);
 /* swap the illustrated previews for the user's real screens when the app is underneath */
 const SCR=[['train','Train','Training'],['meals','Food','Nutrition'],['log','Stats','Recovery'],['today','Today','Everyday habits']];
 const views=SCR.map(([id,ti])=>appView(id,ti));const REAL=views.every(Boolean)&&!o.mock;
 const phone=(cls,attr,inner)=>`<div class="dw-phone ${cls}" ${attr}><div class="dw-scr dw-scr0">${inner||''}</div></div>`;
 if(REAL){
  el.querySelector('[data-k="F"]').innerHTML=`<div class="dw-lbls">${SCR.map((x,i)=>`<div class="dw-lbl" data-fl="${i}">${x[2]}</div>`).join('')}</div>${phone('dw-ph','data-k="FP"',SCR.map((x,i)=>`<div class="dw-layer" data-c="${i}"></div>`).join(''))}`;
  el.querySelector('[data-k="G"]').innerHTML=`<div class="dw-mid dw-gt" data-k="G2">${name?`Built for you, ${esc(name)}.`:'Built around you.'}</div><div class="dw-trio">${phone('dw-ph dw-side','data-p="0"')}${phone('dw-ph dw-side','data-p="2"')}${phone('dw-ph','data-p="1"')}</div>`;
  const fl=[...el.querySelectorAll('[data-c]')];views.forEach((v,i)=>fl[i].appendChild(v));
  const gp={0:appView('meals','Food'),1:appView('today','Today'),2:appView('train','Train')};
  el.querySelectorAll('[data-p]').forEach(p=>{const v=gp[p.dataset.p];if(v)p.firstElementChild.appendChild(v)});
  const size=()=>{const pw=Math.min(innerWidth*.58,240),sw=pw-20,sc=sw/innerWidth,sh=innerHeight*sc;const tr=el.querySelector('.dw-trio');if(tr){tr.style.width=pw+'px';tr.style.height=(sh+20)+'px'}
   el.querySelectorAll('.dw-ph').forEach(ph=>{ph.style.width=pw+'px';ph.style.height=(sh+20)+'px';ph.style.aspectRatio='auto'});
   el.querySelectorAll('.dw-app').forEach(v=>{v.style.transform=`scale(${sc.toFixed(5)})`})};
  size();window.addEventListener('resize',size)}
 const q=s=>el.querySelector(s), S={};el.querySelectorAll('[data-k]').forEach(n=>S[n.dataset.k]=n);
 const cards=[...el.querySelectorAll('[data-c]')], tiles=[...el.querySelectorAll('[data-t]')], rings=[...el.querySelectorAll('[data-r]')], gr=[...el.querySelectorAll('[data-g]')], ms=[...el.querySelectorAll('[data-m]')], sts=[...el.querySelectorAll('[data-st]')], sv=[...el.querySelectorAll('[data-v]')];
 const fls=[...el.querySelectorAll('[data-fl]')],gps=[...el.querySelectorAll('[data-p]')];
 const cap=q('.dw-cap'),tap=q('.dw-tap'),go=q('.dw-go'),ui=q('.dw-ui');
 const rt=S.rt,rtL=rt.getTotalLength?rt.getTotalLength():1600;rt.style.strokeDasharray=rtL;rt.style.strokeDashoffset=rtL;
 gr.slice(0,2).forEach(p=>{const L=p.getTotalLength?p.getTotalLength():500;p.dataset.l=L;if(p.dataset.g==='1'){p.style.strokeDasharray=L;p.style.strokeDashoffset=L}});
 const gDash=gr[0],gL=+gDash.dataset.l;gDash.style.strokeDasharray=`2 7`;

 /* fine dust: depth-sorted points, no glow */
 const cv=q('canvas'),cx=cv.getContext('2d');let W=0,H=0,dpr=1;
 const fit=()=>{dpr=Math.min(2,window.devicePixelRatio||1);W=el.clientWidth;H=el.clientHeight;cv.width=W*dpr;cv.height=H*dpr;cx.setTransform(dpr,0,0,dpr,0,0)};fit();
 const PN=rm?40:110,pts=Array.from({length:PN},()=>({x:Math.random()*2-1,y:Math.random()*2-1,z:Math.random(),s:.3+Math.random()*.9,p:Math.random()*6.28}));
 let lastT=0;
 const dust=(t,dt)=>{cx.clearRect(0,0,W,H);const push=t>26.8&&t<35.3?.22:t>39.8&&t<42.7?.05:.035,rise=t>39.8&&t<44?.05:.004;
  const amb=t<1?t:t>35.4&&t<37.6?.45:1;
  for(const p of pts){if(M){p.z-=dt*push;p.y-=dt*rise*(1-p.z);if(p.z<.02){p.z=1;p.x=Math.random()*2-1;p.y=Math.random()*2-1}if(p.y<-1.2)p.y=1.2}
   const k=1/(.25+p.z*1.6),x=W/2+p.x*W*.55*k,y=H/2+p.y*H*.55*k;if(x<-5||x>W+5||y<-5||y>H+5)continue;
   const a=(.08+.5*(1-p.z))*amb*(.75+.25*Math.sin(t*.8+p.p));cx.fillStyle=`rgba(235,237,242,${a.toFixed(3)})`;cx.beginPath();cx.arc(x,y,p.s*(1.1-p.z*.7),0,6.283);cx.fill()}};

 const set=(n,op,tf)=>{if(!n)return;n.style.opacity=op<.002?0:op.toFixed(3);if(tf!==undefined)n.style.transform=tf};
 let cc=store.get('cc',true),snd=store.get('snd',true);
 const ccB=q('[data-a=cc]'),sB=q('[data-a=snd]');const syncUI=()=>{ccB.setAttribute('aria-pressed',cc);sB.setAttribute('aria-pressed',snd);sB.querySelector('[data-w]').style.display=snd?'':'none'};syncUI();
 let capTxt='';
 const fired=new Set();

 function tick(t,dt){
  t=TW(t);
  dust(t,dt);
  // A: horizon line, then the chrome wordmark resolves
  set(S.line,win(t,.3,3.1,.5,.7)*.8,`scaleX(${(.15+.85*eo((t-.3)/1.4)).toFixed(3)})`);
  { const o=win(t,1.45,3.75,.9,.55),s=1+.03*M*(1-eo((t-1.45)/2.2)),y=-14*M*eio((t-3.1)/.65);set(S.A,o,`translateY(${y}px) scale(${s.toFixed(4)})`);
    S.A.querySelector('.dw-sheen').style.backgroundPosition=`${(100-100*eio((t-2.3)/1.1)).toFixed(1)}% 0`; }
  // B: chapter one + today's date
  set(S.B,win(t,3.45,6.35,.65,.45),`translateY(${(10*M*(1-eo((t-3.45)/1))).toFixed(1)}px)`);
  // C: goal, then the actions that make it real
  set(S.C,win(t,6.45,9.3,.6,.4),`translateY(${(10*M*(1-eo((t-6.45)/1))).toFixed(1)}px)`);set(S.C2,eio((t-8.0)/.6));
  // D: progress rings draw
  set(S.D,win(t,9.3,11.6,.45,.5),`scale(${(1-.04*M*(1-eo((t-9.3)/1.5))).toFixed(4)}) rotate(${(-8*M*(1-eo((t-9.3)/2))).toFixed(2)}deg)`);
  rings.forEach((r,i)=>{const C=+r.getAttribute('stroke-dasharray'),f=[.82,.66,.74][i]*eio((t-9.45-i*.12)/1.5);r.style.strokeDashoffset=(C*(1-f)).toFixed(1)});
  // E: the idea (dotted) becomes real (solid)
  set(S.E,win(t,11.5,16.15,.5,.45));
  gDash.style.opacity=(.3+.7*eio((t-11.6)/.4)).toFixed(3);gDash.style.clipPath=`inset(0 ${(100*(1-eio((t-11.6)/2.3))).toFixed(1)}% 0 0)`;
  { const p=gr[1],L=+p.dataset.l;p.style.strokeDashoffset=(L*(1-eio((t-14.5)/1.35))).toFixed(1);set(gr[2],eio((t-15.6)/.3));set(S.E2,eio((t-15.2)/.6)) }
  // F: training, nutrition, recovery, habits, one per word
  if(REAL){ set(S.F,win(t,16.1,21.25,.3,.4),`scale(${(1-.04*M*(1-eo((t-16.1)/1.2))).toFixed(4)})`);
    const T=[16.26,17.4,18.3,19.55];
    cards.forEach((c,i)=>{const a=T[i],e=i===0?1:eio((t-a)/.55),nx=T[i+1],out=nx!==undefined?eio((t-nx)/.55):0;
     if(i>0&&t<a-.02){c.style.opacity=0;return}
     const x=(1-e)*100-out*28;c.style.transform=M?`translateX(${x.toFixed(2)}%)`:'';c.style.opacity=(M?(1-out*.65):e*(1-out)).toFixed(3);c.style.zIndex=10+i});
    fls.forEach((n,i)=>{const a=T[i],b=T[i+1]!==undefined?T[i+1]:21.3;set(n,win(t,a-.08,b+.05,.3,.22),`translateY(${(6*M*(1-eo((t-a)/.5))).toFixed(1)}px)`)});
  } else {
  set(S.F,win(t,16.1,21.25,.25,.4));
  { const T=[16.26,17.4,18.3,19.55];let top=-1;T.forEach((a,i)=>{if(t>=a-.05)top=i});
    cards.forEach((c,i)=>{const a=T[i],e=eo((t-a)/.6),ef=eo((t-a)/.28),d=Math.max(0,top-i);if(t<a-.05){c.style.opacity=0;return}
     const back=d? eio((t-T[i+d])/.5)+ (d-1):0, y=(40*(1-e))*M-18*back*M, s=1-.06*back*M, op=ef*Math.max(.12,1-.6*Math.min(1,back)-.15*Math.max(0,back-1));
     c.style.opacity=cl(op).toFixed(3);c.style.transform=`translateY(${y.toFixed(1)}px) scale(${s.toFixed(4)})`;c.style.zIndex=10+i}) }
  }
  // G: everything pours into one place; then it's yours
  if(REAL){ set(S.G,win(t,21.0,26.75,.5,.5));
    const sp=eo((t-21.2)/.9),bk=eio((t-23.08)/.9);
    gps.forEach(p=>{const k=+p.dataset.p;if(k===1){p.style.transform=`scale(${(.92+.08*eo((t-21)/1.1)).toFixed(4)})`;p.style.zIndex=3;return}
     const d=k===0?-1:1,f=sp*(1-bk);p.style.transform=M?`translateX(${(d*64*f).toFixed(2)}%) scale(${(.84+.04*f).toFixed(4)}) rotate(${(d*3*f).toFixed(2)}deg)`:'';p.style.opacity=(M?Math.min(sp,1-bk)*.9:f*.9).toFixed(3);p.style.zIndex=1});
    set(S.G2,eio((t-25.2)/.5),`translateY(${(8*M*(1-eo((t-25.2)/.6))).toFixed(1)}px)`);
  } else {
  set(S.G,win(t,21.0,26.75,.6,.5),`scale(${(1-.06*M*(1-eo((t-21)/1.4))+.03*M*eio((t-23.1)/3)).toFixed(4)})`);
  tiles.forEach((n,i)=>{const e=eo((t-(21.3+i*.32))/.6);set(n,e,`translateY(${(18*M*(1-e)).toFixed(1)}px)`)});
  set(S.G1,1-eio((t-25.1)/.4));set(S.G2,eio((t-25.25)/.5));
  }
  // H: every step / milestone / promise: the route draws and the numbers climb
  set(S.H,win(t,26.7,35.45,.6,.3));
  { const f=cl((t-26.81)/7.9)*.82+eio((t-26.81)/7.9)*.18;rt.style.strokeDashoffset=(rtL*(1-f)).toFixed(1);
    try{const p=rt.getPointAtLength(rtL*f);S.rh.setAttribute('cx',p.x);S.rh.setAttribute('cy',p.y)}catch(_){}
    S.H1.style.transform=M?`translateY(${(f*120).toFixed(1)}px) scale(${(1+.12*f).toFixed(4)})`:'';S.H1.style.transformOrigin='50% 60%';
    ms.forEach((m,i)=>{const on=f>[.27,.55,.8][i];m.style.opacity=on?1:.0});
    const a0=eio((t-26.9)/.5),a1=eio((t-28.5)/.5),a2=eio((t-30.8)/.5);set(sts[0],a0);set(sts[1],a1);set(sts[2],a2);
    sv[0].textContent=fmt(steps*eo((t-26.9)/1.6));sv[1].textContent=String(Math.round(3*eo((t-28.5)/2)));sv[2].textContent='Day '+Math.max(1,Math.round(100*Math.pow(eo((t-30.9)/3),2))) }
  // I: the drop
  set(S.I,win(t,35.7,37.45,.45,.3));
  // J: new standard
  set(S.J,win(t,37.68,39.7,.22,.4),`scale(${(1+.05*M*(1-eo((t-37.68)/1.6))).toFixed(4)})`);
  // K: next version of you
  set(S.K,win(t,39.8,42.75,.6,.45),`translateY(${(12*M*(1-eo((t-39.8)/1.2))).toFixed(1)}px)`);
  // L: home
  set(S.L,eio((t-42.9)/1.0),`scale(${(1.04-.04*eo((t-42.9)/2.5)*1+(M?0:0)).toFixed(4)})`);
  S.L1.style.backgroundPosition=`${(100-100*eio((t-43.1)/1.3)).toFixed(1)}% 0`;
  if(t>=END&&!go.classList.contains('on')){go.classList.add('on');ui.querySelector('[data-a=skip]').style.visibility='hidden'}
  ui.style.opacity=t>.8?1:0;
  // captions
  let line='';if(cc)for(const c of CAP){if(t>=c[0]&&t<c[1]&&!c[3]){line=c[2];break}}
  if(line!==capTxt){capTxt=line;if(line){cap.textContent=line;cap.style.opacity=1}else cap.style.opacity=0}
  // haptics
  for(const [ht,k] of HAP){if(t>=ht&&t<ht+.35&&!fired.has(ht)){fired.add(ht);hap(k)}}
 }

 /* clock: audio is the master; the frame clock carries on if audio is late, blocked or muted */
 const a=aud();live=true;a.muted=!snd||!!o.capture;try{a.currentTime=0}catch(_){}
 let base=0,t0=0,started=false,audOK=false,raf=0,finished=false,paused=false;
 const now=()=>performance.now()/1000;
 let reseek=0;
 const clock=()=>{let t=base+(now()-t0);if(audOK&&!a.paused&&!a.ended&&!a.seeking){const at=a.currentTime,d=Math.abs(at-t);
  if(d>.08&&d<1){base=at;t0=now();t=at}            /* small drift: the voice wins */
  else if(d>=1&&now()-reseek>2){reseek=now();try{a.currentTime=t}catch(_){}}}  /* big jump (a seek the file could not do): keep the picture, pull the audio over */
  return t};
 const tryAudio=()=>{try{if(a.readyState<2)return;const t=clock();if(t<a.duration-0.2){if(Math.abs(a.currentTime-t)>.1)a.currentTime=t}const p=a.play();if(p&&p.then)p.then(()=>{audOK=true;tap.style.opacity=0}).catch(()=>{tap.style.opacity=snd?1:0});else audOK=true}catch(_){}};
 const frame=()=>{if(finished||o.capture)return;if(paused){raf=requestAnimationFrame(frame);return}const t=clock();const dt=Math.min(.05,Math.max(0,t-lastT));lastT=t;
  try{tick(t,dt)}catch(e){try{console.error("DialedWelcome",e&&e.message)}catch(_){}finish(true);return}raf=requestAnimationFrame(frame)};
 const begin=()=>{if(started)return;started=true;base=0;t0=now();if(!o.capture)tryAudio();raf=requestAnimationFrame(frame)};
 a.addEventListener('canplay',()=>{if(started&&!audOK)tryAudio()});
 if(a.readyState>=3)begin();else{a.addEventListener('canplaythrough',begin,{once:true});try{a.load()}catch(_){}setTimeout(begin,1200)}

 const onVis=()=>{if(document.hidden){paused=true;base=clock();try{a.pause()}catch(_){}}else if(paused){paused=false;t0=now();tryAudio()}};
 document.addEventListener('visibilitychange',onVis);
 const onRs=()=>fit();window.addEventListener('resize',onRs);

 function finish(fast){if(finished)return;finished=true;live=false;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',onVis);window.removeEventListener('resize',onRs);
  const v0=a.volume;let k=0;const fade=setInterval(()=>{k++;try{a.volume=Math.max(0,v0*(1-k/12))}catch(_){}if(k>=12){clearInterval(fade);try{a.pause();a.volume=v0}catch(_){}}},80);
  el.classList.add('dw-out');setTimeout(()=>{el.remove();end()},fast?650:1000)}
 el.addEventListener('click',e=>{const b=e.target.closest('button');
  if(!b){if(!audOK&&snd)tryAudio();return}
  if(b===go){hap('m');finish(false);return}
  const k=b.dataset.a;if(k==='skip'){hap('l');finish(true)}
  else if(k==='cc'){cc=!cc;store.set('cc',cc);syncUI()}
  else if(k==='snd'){snd=!snd;store.set('snd',snd);a.muted=!snd;if(snd&&!audOK)tryAudio();tap.style.opacity=0;syncUI()}});
 setTimeout(()=>{if(!started)begin()},2500);
 const h={stop:()=>finish(true),seek:t=>{if(Math.abs(t-lastT)>.5)lastT=t;base=t;t0=now();if(audOK)try{a.currentTime=t}catch(_){}},frame:t=>{base=t;t0=now();const dt=Math.min(.05,Math.max(0,t-lastT));lastT=t;tick(t,dt)}};window.DialedWelcome.current=h;return h;
}
window.DialedWelcome={play,preload,prime,duration:LEN};
})();

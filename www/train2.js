/* =====================================================================
   Train v2 — workout dashboard, exercise list, exercise detail, DIALED Focus Mode
   (active workout + rest timer), and the workout completion experience.
   All logging goes through window.DialedTrain (index.html), so ticked sets,
   records, streaks, Apple Health and the Lock Screen timer keep one set of rules.
   Per-set reps and weight are saved in cut_wl_<day><workout>.
   ===================================================================== */
(()=>{
'use strict';
const T=()=>window.DialedTrain||null;
const A=()=>window.DialedApp||{};
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(_){return false}};
const store={get(k,d){try{const v=localStorage.getItem('cut_'+k);return v==null?d:JSON.parse(v)}catch(_){return d}},set(k,v){try{localStorage.setItem('cut_'+k,JSON.stringify(v))}catch(_){}},del(k){try{localStorage.removeItem('cut_'+k)}catch(_){}}};
const toast=t=>{try{A().toast(t)}catch(_){}};
const pref=(k,d)=>store.get('tx_'+k,d);
const setPref=(k,v)=>store.set('tx_'+k,v);
const haptic=k=>{if(!pref('haptic',true))return;try{const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;if(H&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()){if(k==='sel')return H.selectionChanged?H.selectionChanged():H.impact({style:'LIGHT'});if(k==='ok')return H.notification&&H.notification({type:'SUCCESS'});if(k==='warn')return H.notification&&H.notification({type:'WARNING'});return H.impact({style:k==='heavy'?'HEAVY':k==='med'?'MEDIUM':'LIGHT'})}}catch(_){}
  try{if(k==='sel')return;T().buzz(k==='heavy'?[14,30,22]:k==='ok'?[12,40,18]:k==='warn'?[30,40,30]:k==='med'?14:8)}catch(_){}};
const sound=k=>{if(!pref('sound',true))return;try{T().play(k)}catch(_){}};

/* ---------------------------------------------------------------- dates & format */
const DAY=864e5;
const today=()=>{try{return T().today()}catch(_){const x=new Date();return new Date(x-x.getTimezoneOffset()*6e4).toISOString().slice(0,10)}};
const key=t=>{const x=new Date(t);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const add=(k,n)=>{const x=new Date(k+'T12:00:00');x.setDate(x.getDate()+n);return key(x)};
const monday=k=>{const x=new Date(k+'T12:00:00');return add(k,-((x.getDay()+6)%7))};
const DOWS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],WK=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const dowOf=k=>DOWS[new Date(k+'T12:00:00').getDay()];
const _dfC=new Map(),_nfC=new Map();
const fd=(k,o)=>{o=o||{month:'short',day:'numeric'};const key=JSON.stringify(o);let f=_dfC.get(key);if(!f){f=new Intl.DateTimeFormat(undefined,o);_dfC.set(key,f)}return f.format(new Date(k+'T12:00:00'))};
const fmt=(n,dp=0)=>{let f=_nfC.get(dp);if(!f){f=new Intl.NumberFormat(undefined,{minimumFractionDigits:dp,maximumFractionDigits:dp});_nfC.set(dp,f)}return f.format(+n)};
const fmtK=n=>{n=+n||0;return n>=1e5?Math.round(n/1e3)+'k':n>=1e4?(n/1e3).toFixed(1).replace(/\.0$/,'')+'k':Math.round(n).toLocaleString()};
const clock=s=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?h+':'+String(m).padStart(2,'0')+':'+String(x).padStart(2,'0'):m+':'+String(x).padStart(2,'0')};
const fmtDur=ms=>{const m=Math.round((+ms||0)/6e4);if(m<60)return m+' min';return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m'};
const short=n=>{n=String(n||'');const i=n.indexOf(':');return i>-1?n.slice(i+1).trim():n};
const range=r=>{const m=String(r||'').match(/(\d+)\s*[–-]\s*(\d+)/);if(m)return{lo:+m[1],hi:+m[2]};const n=String(r||'').match(/(\d+)/);return n?{lo:+n[1],hi:+n[1]}:{lo:null,hi:null}};

/* ---------------------------------------------------------------- icons */
const I={
 x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 down:'<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
 chev:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
 more:'<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>',
 play:'<svg viewBox="0 0 24 24"><path d="M8 5.8v12.4a1 1 0 0 0 1.55.83l9.3-6.2a1 1 0 0 0 0-1.66l-9.3-6.2A1 1 0 0 0 8 5.8z"/></svg>',
 pause:'<svg viewBox="0 0 24 24"><path d="M8 5.5v13M16 5.5v13"/></svg>',
 replay:'<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
 undo:'<svg viewBox="0 0 24 24"><path d="M9 7L4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H12"/></svg>',
 swap:'<svg viewBox="0 0 24 24"><path d="M7 4L3.5 7.5 7 11M3.5 7.5h13M17 13l3.5 3.5L17 20M20.5 16.5h-13"/></svg>',
 skip:'<svg viewBox="0 0 24 24"><path d="M6 5.5l9 6.5-9 6.5zM18 5.5v13"/></svg>',
 cal:'<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
 edit:'<svg viewBox="0 0 24 24"><path d="M4.5 19.5l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L8.5 18.5z"/></svg>',
 timer:'<svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7"/><path d="M12 9.5v4l2.5 1.5M9.5 3.5h5"/></svg>',
 bell:'<svg viewBox="0 0 24 24"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>',
 leaf:'<svg viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19l7-7"/></svg>',
 info:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/></svg>',
 up:'<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
 dn:'<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
 minus:'<svg viewBox="0 0 24 24"><path d="M5.5 12h13"/></svg>',
 plus:'<svg viewBox="0 0 24 24"><path d="M12 5.5v13M5.5 12h13"/></svg>',
 hist:'<svg viewBox="0 0 24 24"><path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/></svg>',
 trophy:'<svg viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/></svg>',
 share:'<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>',
 fig:'<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><path d="M12 7.5v6.5M12 9.5l-4 3M12 9.5l4 3M12 14l-3 6M12 14l3 6"/></svg>',
 sound:'<svg viewBox="0 0 24 24"><path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
 list:'<svg viewBox="0 0 24 24"><path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/></svg>'
};

/* ---------------------------------------------------------------- skin (same metal tokens as Stats) */
const MONO_D=['#FFFFFF','#E9EBEF','#B9BDC6','#7E838D','#4A4E57'],MONO_L=['#4A4D55','#2A2C33','#0B0C0E','#2A2C33','#6B6E76'];
const skinTok=()=>{const h=document.documentElement,light=h.dataset.theme==='light';let st=null,name='DIALED';
  try{const D=window.DialedStats;const id=D&&D.skinId();if(id){const k=D.skins().find(x=>x.id===id);if(k){name=k.name;const m=k.m;st=[m[0],m[1],m[2],m[3],m[4]||m[3]]}}}catch(_){}
  if(!st){const cs=getComputedStyle(h),g1a=cs.getPropertyValue('--g1a').trim(),g1b=cs.getPropertyValue('--g1b').trim(),g2b=cs.getPropertyValue('--g2b').trim();if(!h.classList.contains('mono')&&g1b){st=[g1a||g1b,g1b,g1b,g2b||g1b,g2b||g1b];name='Color'}}
  if(!st)st=light?MONO_L:MONO_D;
  const line=light?(name==='DIALED'?'#0B0C0E':st[3]):(name==='DIALED'?'#FFFFFF':st[1]),line2=light?(name==='DIALED'?'#4A4D55':st[2]):(name==='DIALED'?'#B9BDC6':st[2]);
  return{name,st,line,line2,light}};
let lastTok='';
const setTok=(el,t)=>{t=t||skinTok();t.st.forEach((c,i)=>el.style.setProperty('--s'+(i+1),c));el.style.setProperty('--ln',t.line);el.style.setProperty('--ln2',t.line2);el.dataset.skin=t.name};
const applySkin=()=>{const t=skinTok(),sig=JSON.stringify(t);if(sig===lastTok)return;lastTok=sig;$$('#tx2,.txs,.txf,.txpill,.txo').forEach(el=>setTok(el,t))};

/* ---------------------------------------------------------------- exercise knowledge
   Muscles, equipment and common mistakes by movement. Technique cues come from the app's demo library. */
const KB=[
 [/romanian|rdl|stiff/i,{m:['hams','glutes','lowback'],s:['forearms'],eq:'Barbell or dumbbells',x:['Bending the knees until it turns into a squat','Letting the bar drift away from the legs','Rounding the lower back to reach lower']}],
 [/deadlift/i,{m:['glutes','hams','lowback','traps'],s:['quads','forearms','lats'],eq:'Barbell',x:['Starting with hips too low, like a squat','Jerking the bar off the floor instead of pushing the floor away','Rounding the back as the bar leaves the floor']}],
 [/front squat/i,{m:['quads','glutes'],s:['abs','lowback'],eq:'Barbell, rack',x:['Elbows dropping so the bar rolls forward','Heels lifting off the floor','Cutting depth short']}],
 [/goblet/i,{m:['quads','glutes'],s:['abs'],eq:'Dumbbell or kettlebell',x:['Leaning the chest forward','Knees caving in on the way up','Rushing the bottom position']}],
 [/hack squat/i,{m:['quads','glutes'],s:[],eq:'Hack squat machine',x:['Heels lifting','Locking the knees hard at the top','Bouncing out of the bottom']}],
 [/split squat|bulgarian/i,{m:['quads','glutes'],s:['hams'],eq:'Dumbbells, bench',x:['Front foot too close to the bench','Pushing through the back leg','Front knee caving in']}],
 [/squat/i,{m:['quads','glutes'],s:['hams','lowback','abs'],eq:'Barbell, rack',x:['Knees caving in on the way up','Heels lifting or weight shifting to the toes','Cutting depth short of parallel']}],
 [/leg press/i,{m:['quads','glutes'],s:['hams'],eq:'Leg press machine',x:['Lower back peeling off the pad at the bottom','Locking the knees hard at the top','Using a range so short it barely bends the knee']}],
 [/lunge|step-up|step up/i,{m:['quads','glutes'],s:['hams','calves'],eq:'Dumbbells',x:['Short steps that push the front knee far past the toes','Torso collapsing forward','Pushing off the back foot instead of the front']}],
 [/hip thrust|glute bridge|bridge/i,{m:['glutes'],s:['hams'],eq:'Barbell, bench',x:['Arching the lower back at the top instead of squeezing the glutes','Feet too far away so the hamstrings take over','Not pausing at the top']}],
 [/leg curl|hamstring curl|nordic/i,{m:['hams'],s:['calves'],eq:'Leg curl machine',x:['Hips lifting off the pad','Swinging the weight','Letting it drop instead of lowering under control']}],
 [/leg extension/i,{m:['quads'],s:[],eq:'Leg extension machine',x:['Kicking the weight up with momentum','Not reaching full extension','Dropping it fast']}],
 [/calf/i,{m:['calves'],s:[],eq:'Machine or step',x:['Bouncing through the bottom','Partial reps without a full stretch','Bending the knees to help']}],
 [/incline.*(press|bench)|incline dumbbell/i,{m:['chest','fdelts'],s:['triceps'],eq:'Bench, dumbbells or barbell',x:['Bench set too steep so it becomes a shoulder press','Flaring the elbows straight out','Bouncing the weight off the chest']}],
 [/bench|chest press|floor press/i,{m:['chest','triceps','fdelts'],s:[],eq:'Barbell, bench',x:['Flaring the elbows to 90°','Lifting the hips off the bench','Bouncing the bar off the chest']}],
 [/push-up|pushup|press-up/i,{m:['chest','triceps','fdelts'],s:['abs'],eq:'Bodyweight',x:['Hips sagging','Half reps that stop short of the floor','Elbows flared straight out']}],
 [/dip/i,{m:['chest','triceps'],s:['fdelts'],eq:'Dip bars',x:['Going so deep the shoulders roll forward','Swinging the legs','Shrugging up into the ears']}],
 [/fly|flye|pec deck|crossover/i,{m:['chest'],s:['fdelts'],eq:'Cable or dumbbells',x:['Bending the elbows so it turns into a press','Going too heavy to control the stretch','Shoulders rolling forward']}],
 [/overhead press|shoulder press|military|arnold|push press/i,{m:['fdelts','triceps'],s:['traps','abs'],eq:'Barbell or dumbbells',x:['Leaning back so the chest does the work','Pressing the bar forward instead of straight up','Flaring the ribs']}],
 [/lateral raise|side raise/i,{m:['sdelts'],s:['traps'],eq:'Dumbbells or cable',x:['Swinging the weights up','Shrugging toward the ears','Raising above shoulder height']}],
 [/rear delt|reverse fly|face pull/i,{m:['rdelts'],s:['traps','upperback'],eq:'Cable or dumbbells',x:['Using the lower back to heave it','Turning it into a row','Going too heavy to pause']}],
 [/shrug/i,{m:['traps'],s:['forearms'],eq:'Dumbbells or barbell',x:['Rolling the shoulders','Bending the elbows','Rushing the top squeeze']}],
 [/pull-up|pullup|chin-up|chinup|pulldown|lat pull/i,{m:['lats','biceps'],s:['upperback','rdelts','forearms'],eq:'Bar or cable machine',x:['Half reps that stop before the chin clears','Swinging or kipping','Shrugging instead of pulling the elbows down']}],
 [/row/i,{m:['lats','upperback'],s:['biceps','rdelts','lowback'],eq:'Barbell, dumbbell or cable',x:['Standing up as you pull','Jerking the weight with the lower back','Shrugging instead of driving the elbows back']}],
 [/hammer curl/i,{m:['biceps','forearms'],s:[],eq:'Dumbbells',x:['Swinging the body','Elbows drifting forward','Cutting the bottom short']}],
 [/curl/i,{m:['biceps'],s:['forearms'],eq:'Dumbbells, barbell or cable',x:['Swinging with the hips','Elbows drifting forward','Dropping the weight on the way down']}],
 [/tricep|pushdown|skull|extension|close-grip|kickback/i,{m:['triceps'],s:[],eq:'Cable or dumbbells',x:['Elbows flaring out','Leaning over to push with the body','Not locking out fully']}],
 [/plank|dead bug|bird dog|hollow|pallof/i,{m:['abs'],s:['obliques','lowback'],eq:'Bodyweight',x:['Hips sagging or piking','Holding the breath','Lower back arching off the floor']}],
 [/leg raise|knee raise|crunch|sit-up|ab wheel|rollout|v-up/i,{m:['abs'],s:['obliques'],eq:'Bodyweight',x:['Swinging with momentum','Pulling on the neck','Arching the lower back']}],
 [/twist|woodchop|side bend|oblique/i,{m:['obliques'],s:['abs'],eq:'Cable or bodyweight',x:['Twisting from the lower back','Moving too fast','Going too heavy']}],
 [/farmer|carry/i,{m:['forearms','traps'],s:['abs'],eq:'Dumbbells or kettlebells',x:['Leaning to one side','Shrugging the shoulders','Short choppy steps']}],
 [/swing|clean|snatch/i,{m:['glutes','hams'],s:['lowback','traps'],eq:'Kettlebell',x:['Squatting it instead of hinging','Lifting with the arms','Overarching at the top']}],
 [/jump|hop|bound|burpee|sprint|mountain climber|interval/i,{m:['quads','calves','glutes'],s:['abs'],eq:'Bodyweight',x:['Landing stiff-legged','Knees caving on landing','Rushing reps without control']}],
 [/walk|bike|cycle|row erg|elliptical|stairs|incline/i,{m:['quads','calves'],s:['glutes'],eq:'Cardio',x:['Holding the rails','Going too hard to keep it steady','Skipping the warm-up']}],
 [/stretch|mobility|foam|yoga/i,{m:[],s:[],eq:'Mat',x:['Bouncing into the stretch','Holding the breath','Forcing range that hurts']}]
];
const MUS={chest:'Chest',fdelts:'Front delts',sdelts:'Side delts',rdelts:'Rear delts',triceps:'Triceps',biceps:'Biceps',forearms:'Forearms',abs:'Abs',obliques:'Obliques',quads:'Quads',hams:'Hamstrings',glutes:'Glutes',calves:'Calves',lats:'Lats',upperback:'Upper back',traps:'Traps',lowback:'Lower back'};
const kb=n=>{const h=KB.find(([re])=>re.test(n||''));return h?h[1]:{m:[],s:[],eq:'',x:[]}};
const musclesOf=L=>{const c={};(L||[]).forEach(e=>{const k=kb(e[0]);k.m.forEach(m=>c[m]=(c[m]||0)+2*(+e[1]||1));k.s.forEach(m=>c[m]=(c[m]||0)+(+e[1]||1))});return c};
/* sensible swaps by movement; the user can also type any exercise */
const SUBS=[
 [/bench press|barbell bench/i,['Dumbbell bench press','Machine chest press','Push-ups','Floor press']],
 [/incline/i,['Incline barbell press','Incline machine press','Low-to-high cable fly','Incline push-ups']],
 [/romanian|rdl/i,['Dumbbell Romanian deadlift','Good morning','Hip thrust','Back extension']],
 [/deadlift/i,['Trap bar deadlift','Romanian deadlift','Hip thrust','Kettlebell swing']],
 [/back squat|squat/i,['Goblet squat','Leg press','Hack squat','Bulgarian split squat']],
 [/leg press/i,['Hack squat','Goblet squat','Walking lunge','Bulgarian split squat']],
 [/lunge/i,['Bulgarian split squat','Step-ups','Reverse lunge','Leg press']],
 [/hip thrust|bridge/i,['Glute bridge','Cable pull-through','Romanian deadlift','Back extension']],
 [/overhead press|shoulder press/i,['Seated dumbbell shoulder press','Machine shoulder press','Arnold press','Landmine press']],
 [/lateral raise/i,['Cable lateral raise','Machine lateral raise','Upright row (wide grip)']],
 [/pull-up|chin-up|pulldown/i,['Lat pulldown','Assisted pull-up','Single-arm cable pulldown','Straight-arm pulldown']],
 [/row/i,['Seated cable row','Chest-supported dumbbell row','One-arm dumbbell row','Machine row']],
 [/curl/i,['Hammer curl','Cable curl','EZ-bar curl','Incline dumbbell curl']],
 [/tricep|pushdown|extension/i,['Overhead cable extension','Skull crushers','Close-grip bench press','Dips']],
 [/leg curl/i,['Seated leg curl','Romanian deadlift','Nordic curl (assisted)','Stability ball curl']],
 [/calf/i,['Seated calf raise','Single-leg calf raise','Leg press calf raise']],
 [/fly|crossover/i,['Pec deck','Dumbbell fly','Cable crossover']],
 [/leg raise|crunch|plank/i,['Dead bug','Cable crunch','Ab wheel rollout','Plank']]
];
const subsOf=n=>{const h=SUBS.find(([re])=>re.test(n));return h?h[1].filter(x=>x.toLowerCase()!==String(n).toLowerCase()):['Dumbbell variation','Machine variation','Cable variation']};

/* stylised front/back muscle map. Shapes are simplified on purpose: it shows which areas work, not anatomy detail */
const BODY={front:[
  ['head','<ellipse cx="50" cy="15" rx="9" ry="10.5"/>'],['neck','<path d="M45 24h10l1 6H44z"/>'],
  ['traps','<path d="M41 30q9-3 18 0l7 4H34z"/>'],
  ['fdelts','<path d="M33 34q-8 1-10 10 2 4 6 4l6-12z"/><path d="M67 34q8 1 10 10-2 4-6 4l-6-12z"/>'],
  ['chest','<path d="M36 37q6-3 13-1v15q-7 3-13-2-2-6 0-12z"/><path d="M64 37q-6-3-13-1v15q7 3 13-2 2-6 0-12z"/>'],
  ['biceps','<path d="M24 50q-3 9-2 17l6 1q3-8 2-17z"/><path d="M76 50q3 9 2 17l-6 1q-3-8-2-17z"/>'],
  ['forearms','<path d="M22 70q-3 10-3 20l5 1q4-9 4-20z"/><path d="M78 70q3 10 3 20l-5 1q-4-9-4-20z"/>'],
  ['abs','<path d="M43 54h14l-1 34q-6 3-12 0z"/>'],
  ['obliques','<path d="M37 53l5 2-1 30-5-6q-2-14 1-26z"/><path d="M63 53l-5 2 1 30 5-6q2-14-1-26z"/>'],
  ['quads','<path d="M36 94q7-3 13 2l-2 40q-5 3-9 0-4-20-2-42z"/><path d="M64 94q-7-3-13 2l2 40q5 3 9 0 4-20 2-42z"/>'],
  ['calves','<path d="M38 145q4-2 8 0l-1 30h-5q-3-15-2-30z"/><path d="M62 145q-4-2-8 0l1 30h5q3-15 2-30z"/>']],
 back:[
  ['head','<ellipse cx="50" cy="15" rx="9" ry="10.5"/>'],['neck','<path d="M45 24h10l1 6H44z"/>'],
  ['traps','<path d="M50 28l14 7-6 12-8 6-8-6-6-12z"/>'],
  ['rdelts','<path d="M33 34q-8 1-10 10 2 4 6 4l6-12z"/><path d="M67 34q8 1 10 10-2 4-6 4l-6-12z"/>'],
  ['upperback','<path d="M37 38l5 10 8 6v6l-12-3q-3-9-1-19z"/><path d="M63 38l-5 10-8 6v6l12-3q3-9 1-19z"/>'],
  ['lats','<path d="M36 58l13 3v14l-9 4q-5-10-4-21z"/><path d="M64 58l-13 3v14l9 4q5-10 4-21z"/>'],
  ['lowback','<path d="M43 78h14v12H43z"/>'],
  ['triceps','<path d="M24 50q-3 9-2 17l6 1q3-8 2-17z"/><path d="M76 50q3 9 2 17l-6 1q-3-8-2-17z"/>'],
  ['forearms','<path d="M22 70q-3 10-3 20l5 1q4-9 4-20z"/><path d="M78 70q3 10 3 20l-5 1q-4-9-4-20z"/>'],
  ['glutes','<path d="M37 91q6-4 13 0v15q-7 4-13 0-2-8 0-15z"/><path d="M63 91q-6-4-13 0v15q7 4 13 0 2-8 0-15z"/>'],
  ['hams','<path d="M37 109q6 2 12 0l-2 29q-5 3-9 0-2-15-1-29z"/><path d="M63 109q-6 2-12 0l2 29q5 3 9 0 2-15 1-29z"/>'],
  ['calves','<path d="M38 142q4-2 8 0l-1 33h-5q-4-16-2-33z"/><path d="M62 142q-4-2-8 0l1 33h5q4-16 2-33z"/>']]};
const bodyMap=(c,o={})=>{const max=Math.max(1,...Object.values(c));const lv=k=>{const v=c[k]||0;return v?Math.max(.28,v/max):0};
  const side=s=>`<svg class="tx-body" viewBox="12 0 76 182" aria-hidden="true">${BODY[s].map(([k,p])=>{const l=['head','neck'].includes(k)?0:lv(k);return`<g class="m${l?' on':''}" style="${l?`--l:${l.toFixed(2)}`:''}">${p}</g>`}).join('')}</svg>`;
  return`<div class="tx-bodies${o.cls?' '+o.cls:''}" role="img" aria-label="Muscles worked: ${esc(Object.keys(c).sort((a,b)=>c[b]-c[a]).slice(0,5).map(k=>MUS[k]).join(', '))}">${side('front')}${side('back')}</div>`};
const topMuscles=(c,n=3)=>Object.keys(c).filter(k=>MUS[k]).sort((a,b)=>c[b]-c[a]).slice(0,n).map(k=>MUS[k]);

/* ---------------------------------------------------------------- history & adaptive targets */
let _hx=null,_hxSig='';
const histIndex=()=>{const sig=(localStorage.length)+'|'+today()+'|'+(localStorage.getItem('cut_wh')||'').length;if(_hx&&sig===_hxSig)return _hx;_hxSig=sig;const ix={},t=today();
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!k.startsWith('cut_wl_'))continue;const d=k.slice(7,17);if(!/^\d{4}-\d\d-\d\d$/.test(d))continue;let o={};try{o=JSON.parse(localStorage.getItem(k)||'{}')||{}}catch(_){}
    Object.entries(o).forEach(([sk,v])=>{if(!v||!v.n)return;const[,s]=sk.split('-').map(Number);const a=(ix[v.n]=ix[v.n]||{});(a[d]=a[d]||[]).push({k:s,r:v.r,w:v.w})})}}catch(_){}
  const WH=store.get('wh',{})||{};const out={};const names=new Set([...Object.keys(ix),...Object.keys(WH)]);
  names.forEach(n=>{const by={};Object.entries(ix[n]||{}).forEach(([d,sets])=>{by[d]={d,sets:sets.sort((a,b)=>a.k-b.k),c:sets.length}});(WH[n]||[]).forEach(x=>{if(!by[x.d])by[x.d]={d:x.d,sets:[],c:+x.c||0,n:+x.n||0,w:+x.w||0};else{by[x.d].n=+x.n||0;if(!by[x.d].w)by[x.d].w=+x.w||0}});
    out[n]=Object.values(by).sort((a,b)=>b.d.localeCompare(a.d))});_hx={all:out,t};return _hx};
const history=n=>(histIndex().all[n]||[]);
const pastOf=n=>history(n).filter(x=>x.d<today());
const sessW=s=>s.sets.length?Math.max(...s.sets.map(x=>+x.w||0),s.w||0):(s.w||0);
const prevText=e=>{const L=pastOf(e[0]);if(!L.length)return'';const s=L[0],w=sessW(s);
  if(s.sets.some(x=>x.r!=null))return`${fd(s.d)} · ${w?fmt(w)+' × ':''}${s.sets.map(x=>x.r??'–').join(' · ')}`;return`${fd(s.d)} · ${w?fmt(w)+' lb · ':''}${s.c}/${s.n||+e[1]} sets`};
const rec=e=>{const t=T();if(!t||t.isTimed(e))return null;const n0=e[0],rg=range(e[2]),inc=t.prInc(n0)||5,n=+e[1]||1,L=pastOf(n0),last=L[0];
  if(last&&last.sets.some(x=>x.r!=null)){const w=sessW(last),rs=last.sets.map(x=>+x.r||0),all=last.sets.length>=n;
    if(!w){return all&&rg.hi&&rs.every(r=>r>=rg.hi)?{t:'Add a rep',why:`You hit ${rg.hi}+ on every set last time`,up:1}:{t:'Match last time',why:`Last: ${rs.join(' · ')} reps`}}
    if(all&&rg.hi&&rs.every(r=>r>=rg.hi))return{w:w+inc,t:`${fmt(w+inc)} lb`,why:`You hit ${rg.hi}+ on every set at ${fmt(w)} lb`,up:1};
    const low=rg.lo?rs.filter(r=>r<rg.lo).length:0;
    if(rg.lo&&(low>=Math.ceil(n/2)||!all)){const p=L[1];if(p&&sessW(p)===w&&p.sets.some(x=>x.r!=null)&&p.sets.filter(x=>(+x.r||0)<rg.lo).length>=Math.ceil(n/2)){const dl=Math.max(5,Math.round(w*.9/5)*5);return{w:dl,t:`${fmt(dl)} lb`,why:`Under ${rg.lo} reps twice at ${fmt(w)} lb. Rebuild from here`,down:1}}
      return{w,t:`${fmt(w)} lb`,why:all?`Stay here until every set reaches ${rg.lo}`:`Finish all ${n} sets at ${fmt(w)} lb first`}}
    return{w,t:`${fmt(w)} lb`,why:`Same weight. Beat ${rs.join(' · ')} reps`}}
  const g=t.suggest(n0);if(g&&g.w)return{w:g.w,t:`${fmt(g.w)} lb`,why:g.s,up:g.up,down:g.down};if(g)return{t:g.t,why:g.s};return null};
const prOf=n=>{const p=(store.get('prs',{})||{})[n];return p&&+p.w>0?+p.w:null};
const bodyweight=e=>/push-up|pushup|pull-up|chin-up|dip|plank|leg raise|crunch|dead bug|bird dog|burpee|mountain climber|hollow|jump|hop|walk|sprint|interval|stretch/i.test(e[0]);

/* ---------------------------------------------------------------- dashboard */
let root=null,openRow=-1,selKey=null;
const W=()=>{try{return T().W()||{}}catch(_){return{}}};
const schedMap=()=>{const m={};try{T().schedule().forEach(x=>{if(x.dow)(m[x.dow]=m[x.dow]||[]).push(x.name)})}catch(_){}return m};
const dayState=(k,name)=>{if(!name)return'rest';const L=W()[name]||[],d=store.get('w_'+k+name,{})||{};let tot=0,c=0;L.forEach((e,i)=>{for(let s=0;s<(+e[1]||0);s++){tot++;if(d[i+'-'+s])c++}});
  if(tot&&c>=tot||store.get('wen_'+k+name,0))return'done';if(c)return k<today()?'part':'prog';return k<today()?'miss':k===today()?'today':'plan'};
const progOf=name=>{const L=W()[name]||[],d=T().done(name);let tot=0,c=0;L.forEach((e,i)=>{for(let s=0;s<(+e[1]||0);s++){tot++;if(d[i+'-'+s])c++}});return{tot,c}};
const estMin=L=>{let s=0;L.forEach(e=>{const n=+e[1]||0,t=T().isTimed(e);s+=n*(t?(T().secsOf(e[2])||40)+30:40+T().restSecs(e))});return Math.max(10,Math.round(s/60/5)*5)};
const selName=()=>{const t=today();selKey=selKey||t;const m=schedMap(),dw=dowOf(selKey);const pick=store.get('tx_pick',null);
  if(pick&&pick.d===selKey&&W()[pick.n])return pick.n;return(m[dw]||[])[0]||null};

const mount=()=>{const tl=document.getElementById('trlift');if(!tl||root)return!!root;if(!T())return false;
  root=document.createElement('div');root.id='tx2';tl.prepend(root);tl.classList.add('tx2');setTok(root);
  root.addEventListener('click',onClick);root.addEventListener('change',onChange);render();return true};
const render=()=>{if(!root)return;applySkin();const t=T(),Wk=W(),tday=today(),m=schedMap(),w0=monday(tday);selKey=selKey||tday;
  const name=selName(),isToday=selKey===tday,L=name?Wk[name]||[]:[];
  const strip=WK.map((dw,i)=>{const k=add(w0,i),n=(m[dw]||[])[0]||null,st=dayState(k,n);
    return`<button class="tx-d ${st}${k===tday?' now':''}${k===selKey?' sel':''}" data-sel="${k}" aria-pressed="${k===selKey}" aria-label="${fd(k,{weekday:'long'})}: ${n?esc(short(n))+(st==='done'?', done':''):'rest'}"><span>${dw[0]}</span><b>${new Date(k+'T12:00:00').getDate()}</b><i>${st==='done'?I.check:''}</i></button>`}).join('');
  const locked=name&&!t.isPro()&&name!==t.free();
  let hero='',list='';
  if(!name){const nx=(()=>{for(let j=1;j<=7;j++){const k=add(selKey,j),n=(m[dowOf(k)]||[])[0];if(n)return{k,n}}return null})();
    hero=`<div class="tx-hero rest tx-in"><div class="tx-glow" aria-hidden="true"></div><span class="tx-eye">${isToday?'Today':fd(selKey,{weekday:'long'})}</span><h2 class="tx-h">Rest day</h2>
      <p class="tx-sub">Recovery is when the work pays off. An easy 30–45 minute walk keeps you moving.${nx?`<br>Next: <b>${esc(short(nx.n))}</b> · ${nx.k===add(tday,1)?'tomorrow':fd(nx.k,{weekday:'long'})}`:''}</p>
      <div class="tx-anyway"><span class="tx-eye">Train anyway</span>${Object.keys(Wk).map(n=>`<button class="tx-pickw" data-pick="${esc(n)}">${esc(short(n))}</button>`).join('')}</div></div>`}
  else if(locked){hero=`<div class="tx-hero tx-in">${t.lockHTML(name)}</div>`}
  else{const pg=isToday?progOf(name):{tot:L.reduce((a,e)=>a+(+e[1]||0),0),c:0},mus=musclesOf(L),top=topMuscles(mus,3),pct=pg.tot?pg.c/pg.tot:0,fin=isToday&&pg.tot&&pg.c>=pg.tot,mins=estMin(L);
    const saved=isToday&&!fin&&!!+store.get('wen_'+tday+name,0),live=isToday&&!!(fx&&fx.d===name&&fx.date===tday);
    const label=fin?'Workout complete':live?'Back to workout':saved?'Resume workout':pg.c&&isToday?'Continue workout':isToday?'Start workout':`Start ${fd(selKey,{weekday:'long'})}’s workout`;
    hero=`<div class="tx-hero tx-in"><div class="tx-glow" aria-hidden="true"></div>
      <div class="tx-ht"><div class="tx-hl"><span class="tx-eye">${isToday?(fin?'Today · complete':live?'Today · in progress':saved?'Today · saved':'Today'):fd(selKey,{weekday:'long',month:'short',day:'numeric'})}${store.get('tx_pick',null)&&store.get('tx_pick',{}).d===selKey?' · picked':''}</span>
        <h2 class="tx-h">${esc(short(name))}</h2>${name.includes(':')?`<span class="tx-k">${esc(name.split(':')[0])}</span>`:''}
        <div class="tx-tags">${top.map(x=>`<span>${x}</span>`).join('')}</div></div>${bodyMap(mus)}</div>
      <div class="tx-stats"><div><b>${mins}</b><span>min</span></div><div><b>${L.length}</b><span>exercises</span></div><div><b>${pg.tot}</b><span>sets</span></div>${isToday?`<div><b>${pg.c}<small>/${pg.tot}</small></b><span>done</span></div>`:''}</div>
      ${isToday?`<div class="tx-line" aria-hidden="true"><i style="--p:${(pct*100).toFixed(1)}%"></i></div>`:''}
      <button class="tx-go${fin?' done':''}" data-a="${fin?'summary':'go'}" data-n="${esc(name)}">${fin?I.check:I.play}<span>${fin?'View summary':label}</span></button></div>`;
    list=exList(name,L,isToday)}
  const cool=name&&!locked?coolBlock(name):'';
  root.innerHTML=`<div class="tx-wk tx-in"><div class="tx-wkh"><span class="tx-eye">Week of ${fd(w0)}</span><button class="tx-mgr" data-a="menu" aria-label="Workout settings">${I.more}</button></div><div class="tx-strip">${strip}</div></div>${hero}${list}${cool}`;
  $$('.tx-in',root).forEach((el,i)=>el.style.setProperty('--i',Math.min(i,10)));
  if(window.__txFirst!==1){window.__txFirst=1}else root.classList.add('tx-quiet');
  const cali=document.getElementById('calicard');if(cali&&cali.parentElement!==root.parentElement)root.after(cali)};
const exList=(name,L,isToday)=>{const t=T(),d=isToday?t.done(name):{},lw=t.lw();
  return`<div class="tx-list tx-in"><div class="tx-lh"><span class="tx-eye">${L.length} exercises</span><span class="tx-eye dim">Tap a bar to log a set</span></div>${L.map((e,i)=>{const n=+e[1]||0,timed=t.isTimed(e);let c=0;for(let s=0;s<n;s++)if(d[i+'-'+s])c++;
    const pv=prevText(e),pr=prOf(e[0]),cali=t.cali(e[0]),r=isToday?rec(e):null,open=openRow===i;
    return`<div class="tx-ex${n&&c>=n?' done':''}${open?' open':''}" data-row="${i}">
     <button class="tx-th" data-demo="${i}" aria-label="How to do ${esc(e[0])}">${t.demoSvg(e[0],.55,'','34 -14 176 170')}</button>
     <button class="tx-exm" data-open="${i}" aria-expanded="${open}"><b>${esc(e[0])}</b><span>${n} × ${esc(e[2])}${cali?` · Level ${cali.i+1}/${cali.of}`:''}${pv?` <em>· Last ${esc(pv.split(' · ')[1]||'')}</em>`:''}${pr?` <i class="tx-pr">${I.trophy}${fmt(pr)}</i>`:''}</span></button>
     <button class="tx-dots" data-menu="${i}" aria-label="More for ${esc(e[0])}">${I.more}</button>
     <div class="tx-segs" style="--n:${n}">${Array.from({length:n},(_,s)=>`<button class="tx-sg${d[i+'-'+s]?' on':''}" data-set="${i}-${s}" ${isToday?'':'disabled'} aria-pressed="${!!d[i+'-'+s]}" aria-label="${esc(e[0])} set ${s+1}"><i></i></button>`).join('')}<span class="tx-cnt">${c}/${n}</span></div>
     ${open?`<div class="tx-pan">${timed?'':`<div class="tx-wt"><button data-wt="-1" aria-label="Less weight">${I.minus}</button><label><input type="number" inputmode="decimal" step="0.5" data-w="${i}" value="${esc(lw[e[0]]??(r&&r.w?r.w:''))}" placeholder="${bodyweight(e)?'+0':'0'}" aria-label="${esc(e[0])} weight"><span>lb</span></label><button data-wt="1" aria-label="More weight">${I.plus}</button></div>`}
       ${r?`<div class="tx-rec${r.up?' up':r.down?' dn':''}"><b>${r.up?'↑ ':r.down?'↓ ':''}${esc(r.t)}</b><span>${esc(r.why||'')}</span></div>`:timed?'':`<div class="tx-rec"><b>First time</b><span>Pick a weight you could do 2 more reps with. DIALED sets the next target from your reps.</span></div>`}
       ${e[3]?`<p class="tx-note">${esc(e[3])}</p>`:''}
       <div class="tx-acts"><button data-demo="${i}">${I.fig}Form</button><button data-hist="${i}">${I.hist}History</button><button data-swap="${i}">${I.swap}Swap</button><button data-menu="${i}">${I.list}Sets &amp; order</button></div></div>`:''}
    </div>`}).join('')}</div>`};
const coolBlock=name=>{const t=T(),C=t.coolList(name);if(!C)return'';const done=t.coolDone(name),mins=Math.max(1,Math.round(C.reduce((a,x)=>a+x[1]*(x[2]?2:1),0)/60));
  return`<details class="tx-cool tx-in"${store.get('tx_coolOpen',false)?' open':''}><summary><span class="tx-ci">${I.leaf}</span><div><b>Cooldown${done?' · done':''}</b><span>${C.length} stretches · about ${mins} min · optional</span></div><i>${I.down}</i></summary>
   <ul>${C.map(x=>`<li><span>${esc(x[0])}</span><em>${x[1]>=60?Math.round(x[1]/60)+' min':x[1]+' s'}${x[2]?' each side':''}</em></li>`).join('')}</ul><button class="tx-btn ghost wide" data-a="cool" data-n="${esc(name)}">${done?'Do it again':'Start cooldown'}</button></details>`};

/* ---------------------------------------------------------------- dashboard events */
let holdT=0;
function onClick(e){const b=e.target.closest('button,summary');if(!b||!root.contains(b))return;const ds=b.dataset,t=T();
  if(b.tagName==='SUMMARY'){setTimeout(()=>store.set('tx_coolOpen',b.parentElement.open),0);return}
  if(ds.sel){selKey=ds.sel;openRow=-1;haptic('sel');render();return}
  if(ds.pick){store.set('tx_pick',{d:selKey,n:ds.pick});haptic('sel');render();return}
  if(ds.set){if(b.disabled)return;const[i,k]=ds.set.split('-').map(Number),name=selName();const on=!b.classList.contains('on');toggleSet(name,i,k,on,b);return}
  if(ds.open!=null){const i=+ds.open;openRow=openRow===i?-1:i;haptic('sel');render();return}
  if(ds.demo!=null){detailSheet(selName(),+ds.demo);return}
  if(ds.hist!=null){histSheet(selName(),+ds.hist);return}
  if(ds.swap!=null){swapSheet(selName(),+ds.swap);return}
  if(ds.menu!=null){exMenu(selName(),+ds.menu);return}
  if(ds.wt){const inp=b.parentElement.querySelector('input'),L=W()[selName()],e=L[+inp.dataset.w],step=(t.prInc(e[0])>=10?5:2.5)*(+ds.wt);inp.value=Math.max(0,Math.round(((parseFloat(inp.value)||0)+step)*10)/10);t.setWeight(e[0],inp.value);haptic('sel');return}
  const a=ds.a;if(!a)return;
  if(a==='go')return focus(ds.n);
  if(a==='summary')return complete(ds.n,{review:true});
  if(a==='menu')return mgrSheet();
  if(a==='cool'){t.openCool(ds.n);return}
}
function onChange(e){const inp=e.target;if(inp.dataset.w==null)return;const L=W()[selName()],ex=L&&L[+inp.dataset.w];if(!ex)return;T().setWeight(ex[0],inp.value)}
const toggleSet=(name,i,k,on,btn)=>{const t=T(),e=W()[name][i];const w=t.lw()[e[0]];const r=range(e[2]);
  void r;const res=t.markSet(name,i,k,on,{w:w!=null&&w!==''?+w:null,r:null});haptic(on?'med':'sel');if(on)sound('up');
  if(btn){btn.classList.toggle('on',on);btn.setAttribute('aria-pressed',on);if(on){btn.classList.add('pop');setTimeout(()=>btn.classList.remove('pop'),500)}}
  if(res&&res.allDone){setTimeout(()=>complete(name),450)}else setTimeout(render,on?380:0)};

/* ---------------------------------------------------------------- sheets */
let sheetEl=null;
const closeSheet=now=>{if(sheetEl&&sheetEl._close)sheetEl._close(now)};
const sheet=(title,body,{full=false,foot='',onClick=null,cls='',onClose=null}={})=>{closeSheet(true);const scrim=document.createElement('div');scrim.className='txs-scrim';const s=document.createElement('div');
  s.className='txs'+(full?' full':'')+(cls?' '+cls:'');s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.setAttribute('aria-label',title);setTok(s);
  s.innerHTML=`<div class="grab" aria-hidden="true"></div><div class="hd"><b class="ttl">${esc(title)}</b><button class="xb" data-a="close" aria-label="Close">${I.x}</button></div><div class="bd">${body}</div>${foot?`<div class="foot">${foot}</div>`:''}`;
  document.body.append(scrim,s);requestAnimationFrame(()=>{scrim.classList.add('on');s.classList.add('on')});sheetEl=s;
  const close=now=>{if(s._gone)return;s._gone=1;scrim.classList.remove('on');s.classList.remove('on');setTimeout(()=>{scrim.remove();s.remove()},now||RM()?0:360);if(sheetEl===s)sheetEl=null;if(onClose)onClose()};
  s._close=close;scrim.onclick=()=>close();s.addEventListener('click',e=>{if(e.target.closest('[data-a=close]'))return close();if(onClick)onClick(e,s,close)});
  let y0=null,dy=0;s.addEventListener('touchstart',e=>{const bd=$('.bd',s);if(e.target.closest('.bd')&&bd.scrollTop>0)return;if(e.target.closest('input,.tx-stage'))return;y0=e.touches[0].clientY;dy=0;s.style.transition='none'},{passive:true});
  s.addEventListener('touchmove',e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);s.style.setProperty('--dy',dy+'px')},{passive:true});
  s.addEventListener('touchend',()=>{if(y0==null)return;s.style.transition='';s.style.setProperty('--dy','0px');if(dy>110)close();y0=null},{passive:true});
  return s};

/* exercise detail: animated form guide, muscles, equipment, technique, common mistakes, history */
let demoRAF=0;
const detailSheet=(name,i,onDone)=>{const t=T(),e=(W()[name]||[])[i];if(!e)return;const k=kb(e[0]),cues=t.cues(e[0]),mus={};k.m.forEach(m=>mus[m]=2);k.s.forEach(m=>mus[m]=1);
  const H=pastOf(e[0]).slice(0,3),pr=prOf(e[0]);let playing=!RM(),speed=1,t0=performance.now(),off=0;
  const s=sheet(e[0],`<div class="tx-stage"><div class="tx-fig">${t.demoSvg(e[0],0,'txfig')}</div><div class="tx-floor" aria-hidden="true"></div>
     <div class="tx-sc"><button data-dp aria-label="Pause">${I.pause}</button><button data-dr aria-label="Replay">${I.replay}</button><button data-dsp class="sp" aria-label="Playback speed">1×</button></div><span class="tx-guide">Animated form guide</span></div>
   <div class="tx-dchips"><span>${+e[1]} × ${esc(e[2])}</span>${k.eq?`<span>${esc(k.eq)}</span>`:''}${pr?`<span class="pr">${I.trophy}PR ${fmt(pr)} lb</span>`:''}</div>
   ${k.m.length?`<div class="tx-dmus">${bodyMap(mus,{cls:'sm'})}<div><span class="tx-eye">Works</span><p><b>${k.m.map(m=>MUS[m]).join(', ')}</b>${k.s.length?`<br><span>Helps: ${k.s.map(m=>MUS[m]).join(', ')}</span>`:''}</p></div></div>`:''}
   ${cues.length?`<div class="tx-dsec"><span class="tx-eye">Technique</span><ol>${cues.map(c=>`<li>${c}</li>`).join('')}</ol></div>`:''}
   ${k.x.length?`<div class="tx-dsec bad"><span class="tx-eye">Common mistakes</span><ul>${k.x.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></div>`:''}
   ${H.length?`<div class="tx-dsec"><span class="tx-eye">Your last sessions</span>${H.map(x=>`<div class="tx-hr"><span>${fd(x.d,{weekday:'short',month:'short',day:'numeric'})}</span><b>${sessW(x)?fmt(sessW(x))+' lb':'Bodyweight'}</b><em>${x.sets.some(y=>y.r!=null)?x.sets.map(y=>y.r??'–').join(' · ')+' reps':`${x.c}/${x.n||+e[1]} sets`}</em></div>`).join('')}</div>`:''}
   ${e[3]?`<p class="tx-note">${esc(e[3])}</p>`:''}
   <a class="tx-yt" href="https://www.youtube.com/results?search_query=${encodeURIComponent('how to do '+e[0].replace(/\(.*?\)/g,'')+' proper form')}" target="_blank" rel="noopener">Watch a video demo on YouTube</a>`,
   {full:true,cls:'detail',onClose:()=>{cancelAnimationFrame(demoRAF);if(onDone)onDone()},onClick:(ev,s)=>{const b=ev.target.closest('button');if(!b)return;
     if(b.hasAttribute('data-dp')){playing=!playing;if(playing){t0=performance.now()-off;loop()}b.innerHTML=playing?I.pause:I.play;b.setAttribute('aria-label',playing?'Pause':'Play');haptic('sel')}
     if(b.hasAttribute('data-dr')){off=0;t0=performance.now();if(!playing){playing=true;$('[data-dp]',s).innerHTML=I.pause;loop()}haptic('sel')}
     if(b.hasAttribute('data-dsp')){speed=speed===1?.5:1;b.textContent=speed===1?'1×':'½×';t0=performance.now()-off/speed*speed;haptic('sel')}}});
  const f=$('#txfig',s)||$('.txfig',s);let last=performance.now();
  const draw=ph=>{try{f.innerHTML=t.demoDraw(e[0],ph)}catch(_){}};
  const loop=()=>{cancelAnimationFrame(demoRAF);const step=now=>{if(!s.isConnected||!playing)return;off+=(now-last)*speed;last=now;draw((1-Math.cos(off/2600*2*Math.PI))/2);demoRAF=requestAnimationFrame(step)};last=performance.now();demoRAF=requestAnimationFrame(step)};
  if(f){if(playing)loop();else draw(.5)}};
const histSheet=(name,i)=>{const e=(W()[name]||[])[i];if(!e)return;const H=history(e[0]),pr=prOf(e[0]);
  sheet(e[0],`<div class="tx-hsum"><div><span class="tx-eye">Best</span><b>${pr?fmt(pr):'–'}<small>${pr?'lb':''}</small></b></div><div><span class="tx-eye">Sessions</span><b>${H.length}</b></div><div><span class="tx-eye">Last</span><b>${H[0]?fd(H[0].d):'–'}</b></div></div>
   ${H.length?H.map(x=>`<div class="tx-hr"><span>${fd(x.d,{weekday:'short',month:'short',day:'numeric',year:x.d.slice(0,4)!==today().slice(0,4)?'numeric':undefined})}</span><b>${sessW(x)?fmt(sessW(x))+' lb':'–'}</b><em>${x.sets.some(y=>y.r!=null)?x.sets.map(y=>(y.w&&y.w!==sessW(x)?fmt(y.w)+'×':'')+(y.r??'–')).join(' · '):`${x.c}/${x.n||+e[1]} sets`}</em></div>`).join(''):`<p class="tx-sub">No sessions yet. Log this exercise once and its history starts here.</p>`}`,{full:true})};
const swapSheet=(name,i,after)=>{const t=T(),L=(W()[name]||[]).slice(),e=L[i];if(!e)return;const opts=subsOf(e[0]);
  sheet('Swap exercise',`<p class="tx-sub">Replace <b>${esc(e[0])}</b> in ${esc(short(name))}. Sets, reps and today’s ticked sets stay.</p>
   <div class="tx-opts">${opts.map(o=>`<button class="tx-opt" data-o="${esc(o)}"><span>${esc(o)}</span>${I.chev}</button>`).join('')}</div>
   <label class="tx-f"><span>Or type any exercise</span><input id="txsw" type="text" maxlength="48" placeholder="e.g. Smith machine squat" autocomplete="off"></label>`,
   {foot:`<button class="tx-btn wide" data-a="sw">Use this exercise</button>`,onClick:(ev,s,close)=>{const o=ev.target.closest('[data-o]');let v=o?o.dataset.o:(ev.target.closest('[data-a=sw]')?$('#txsw',s).value.trim():'');if(!v)return;
     L[i]=[v,e[1],e[2],e[3]||''];t.setPlanDay(name,L);haptic('ok');toast(`${e[0]} → ${v}`);close();t.rerender();render();if(after)after()}})};
const exMenu=(name,i)=>{const t=T(),L0=W()[name]||[],e=L0[i];if(!e)return;
  const s=sheet(e[0],`<div class="tx-mrow"><span>Sets</span><div class="tx-step"><button data-sets="-1" aria-label="Fewer sets">${I.minus}</button><b id="txns">${+e[1]}</b><button data-sets="1" aria-label="More sets">${I.plus}</button></div></div>
   <div class="tx-mrow"><span>Order</span><div class="tx-step"><button data-mv="-1" ${i===0?'disabled':''} aria-label="Move up">${I.up}</button><b>${i+1} of ${L0.length}</b><button data-mv="1" ${i===L0.length-1?'disabled':''} aria-label="Move down">${I.dn}</button></div></div>
   <div class="tx-mlinks"><button data-x="form">${I.fig}Form guide<i>${I.chev}</i></button><button data-x="hist">${I.hist}History<i>${I.chev}</i></button><button data-x="swap">${I.swap}Swap exercise<i>${I.chev}</i></button></div>
   <p class="tx-note">Changes apply to ${esc(short(name))} from now on.</p>`,{onClick:(ev,s,close)=>{const b=ev.target.closest('button');if(!b||b.disabled)return;const L=(W()[name]||[]).slice();
     if(b.dataset.sets){const n=Math.max(1,Math.min(10,(+L[i][1]||1)+(+b.dataset.sets)));L[i]=[L[i][0],n,L[i][2],L[i][3]||''];t.setPlanDay(name,L);$('#txns',s).textContent=n;haptic('sel');t.rerender();render();return}
     if(b.dataset.mv){const j=i+(+b.dataset.mv);if(j<0||j>=L.length)return;const map={};L.forEach((_,q)=>map[q]=q);map[i]=j;map[j]=i;const tmp=L[i];L[i]=L[j];L[j]=tmp;t.remap(name,map);t.setPlanDay(name,L);haptic('sel');close();t.rerender();openRow=-1;render();setTimeout(()=>exMenu(name,j),380);return}
     if(b.dataset.x==='form'){close(true);detailSheet(name,i)}if(b.dataset.x==='hist'){close(true);histSheet(name,i)}if(b.dataset.x==='swap'){close(true);swapSheet(name,i)}}})};
const REST_OPTS=[[0,'Auto'],[60,'1:00'],[90,'1:30'],[120,'2:00'],[150,'2:30'],[180,'3:00'],[240,'4:00']];
const mgrSheet=()=>{const t=T(),cool=store.get('coolOn',true)!==false;
  sheet('Workout settings',`<div class="tx-mlinks"><button data-m="days">${I.cal}Change workout days<i>${I.chev}</i></button>${t.isCustom()?`<button data-m="plan">${I.edit}Edit my plan<i>${I.chev}</i></button>`:''}</div>
   <div class="tx-msec"><span class="tx-eye">Rest timer</span><div class="tx-chips">${REST_OPTS.map(([v,l])=>`<button data-rest="${v}" aria-pressed="${pref('rest',0)===v}">${l}</button>`).join('')}</div><p class="tx-note">Auto rests longer after heavy compound sets (up to 3 min) and shorter after isolation work.</p></div>
   <div class="tx-msec"><label class="tx-tg"><span>${I.sound}Sounds</span><input type="checkbox" data-p="sound" ${pref('sound',true)?'checked':''}><i></i></label><label class="tx-tg"><span>${I.bell}Haptics</span><input type="checkbox" data-p="haptic" ${pref('haptic',true)?'checked':''}><i></i></label><label class="tx-tg"><span>${I.leaf}Show cooldowns</span><input type="checkbox" data-p="cool" ${cool?'checked':''}><i></i></label></div>
   <details class="tx-tips"><summary>Training tips<i>${I.down}</i></summary><p><b>Keep the weight heavy.</b> Cut volume before you cut load.</p><p><b>Earn the next weight.</b> When every set reaches the top of the rep range, DIALED moves the weight up. Miss twice and it resets you a little lower.</p><p><b>Leave 1–2 reps in the tank</b> on compound lifts. Take only the last set of isolation work close to failure.</p><p><b>Abs show from body fat,</b> not crunches. The core work builds them; the diet reveals them.</p><p class="tx-note">Stop if anything hurts. Not medical advice.</p></details>`,
   {full:true,onClick:(ev,s,close)=>{const b=ev.target.closest('button');if(b&&b.dataset.m){close(true);b.dataset.m==='days'?t.openDays():t.editPlan();return}
     if(b&&b.dataset.rest!=null){setPref('rest',+b.dataset.rest);$$('[data-rest]',s).forEach(x=>x.setAttribute('aria-pressed',x===b));haptic('sel');return}}});
  $$('.txs [data-p]').forEach(inp=>inp.addEventListener('change',()=>{const k=inp.dataset.p;if(k==='cool'){store.set('coolOn',inp.checked);T().rerender();render()}else setPref(k,inp.checked);haptic('sel')}))};
const restFor=e=>{const p=pref('rest',0);return p||T().restSecs(e)};

/* ---------------------------------------------------------------- DIALED Focus Mode */
let fx=store.get('tx_fx',null),fEl=null,pill=null,iv=0;
const saveFx=()=>store.set('tx_fx',fx);
const firstOpen=(name,skip)=>{const L=W()[name]||[],d=T().done(name);for(let i=0;i<L.length;i++){if(skip&&skip.includes(i))continue;for(let k=0;k<(+L[i][1]||0);k++)if(!d[i+'-'+k])return[i,k]}return null};
const focus=name=>{const t=T();if(!t||!W()[name])return;if(!t.isPro()&&name!==t.free()){toast('Unlock your full plan to train this workout');return}try{t.claimFree&&t.claimFree(name)}catch(_){}(window.dtrack||function(){})('workout_started',{source:'focus'},{key:'wo_'+today()+name});
  closeSheet(true);if(fx&&(fx.date!==today()||fx.d!==name||fx.ph==='end'))fx=null;
  if(!fx){const nx=firstOpen(name,[]);if(!nx){complete(name,{review:true});return}fx={d:name,date:today(),t0:+store.get('wst_'+today()+name,0)||Date.now(),i:nx[0],k:nx[1],ph:'work',skip:[],undo:[],reps:{},min:false};sound('up');haptic('med')}
  fx.min=false;saveFx();open()};
const open=()=>{hidePill();if(!fEl){fEl=document.createElement('div');fEl.className='txf';fEl.setAttribute('role','dialog');fEl.setAttribute('aria-modal','true');fEl.setAttribute('aria-label','Workout focus mode');document.body.appendChild(fEl);fEl.addEventListener('click',fClick);fEl.addEventListener('input',fInput)}
  fEl.classList.remove('gone');setTok(fEl);document.body.classList.add('txf-on');requestAnimationFrame(()=>{if(fEl)fEl.classList.add('on')});draw();startTick()};
const minimize=()=>{if(!fx)return;fx.min=true;saveFx();if(fEl){fEl.classList.remove('on');setTimeout(()=>{if(fx&&fx.min&&fEl)fEl.classList.add('gone')},RM()?0:300)}document.body.classList.remove('txf-on');showPill();haptic('sel');try{render()}catch(_){}};
const shut=()=>{stopTick();if(fEl){fEl.classList.remove('on');const el=fEl;fEl=null;setTimeout(()=>el.remove(),RM()?0:320)}document.body.classList.remove('txf-on');hidePill();try{T().flush()}catch(_){}try{T().rerender()}catch(_){}render()};
const startTick=()=>{stopTick();iv=setInterval(tick,250);tick()};const stopTick=()=>{clearInterval(iv);iv=0};
const elapsed=()=>fx?Math.max(0,(Date.now()-fx.t0)/1000):0;
const restLeft=()=>!fx?0:fx.paused?fx.pLeft:Math.max(0,(fx.rEnd-Date.now())/1000);
const tick=()=>{if(!fx)return stopTick();const el=fEl&&!fx.min?fEl:null;
  if(el){const c=$('.txf-clock',el);if(c)c.textContent=clock(elapsed())}
  if(fx.ph==='rest'){const left=restLeft();if(el){const b=$('.txf-rt b',el),r=$('.txf-rr',el);if(b)b.textContent=clock(Math.ceil(left));if(r)r.style.setProperty('--off',(1-left/Math.max(1,fx.rTot)).toFixed(4))}
    if(pill)updPill();if(!fx.paused&&left<=0){sound('up');haptic('warn');goNext()}}
  else if(fx.timing){const left=Math.max(0,(fx.timing.end-Date.now())/1000);if(el){const b=$('.txf-big b',el);if(b)b.textContent=clock(Math.ceil(left))}if(left<=0){fx.timing=null;sound('up');haptic('ok');doSet(Date.now())}}
  else if(pill)updPill()};
const goNext=()=>{if(!fx)return;const nx=firstOpen(fx.d,fx.skip);if(!nx){return finishFx()}fx.i=nx[0];fx.k=nx[1];fx.ph='work';fx.paused=false;fx.timing=null;saveFx();draw();try{T().laSync()}catch(_){}};
const finishFx=()=>{if(!fx)return;const name=fx.d;try{if(!+store.get('wen_'+today()+name,0))store.set('wen_'+today()+name,Date.now())}catch(_){}try{try{const s0=sessionOf(name,today());(window.dtrack||function(){})('workout_completed',{sets:s0.sets,full:!!(s0.tot&&s0.sets>=s0.tot),minutes:Math.round((Date.now()-fx.t0)/6e4)})}catch(_){}const S0=sessionOf(name,today()),wst=+store.get('wst_'+today()+name,0)||fx.t0,dur=Date.now()-wst,sum=`${fmtDur(dur)} · ${S0.sets} set${S0.sets===1?'':'s'}${S0.vol?` · ${fmtK(S0.vol)} lb`:''}`;window.__liveDone={mode:'workout',title:short(name),summary:sum,detail:sum,clockText:clock(dur/1000),setsDone:S0.sets,setsTotal:S0.tot,at:Date.now()}}catch(_){}fx.ph='end';saveFx();shut();fx=null;store.del('tx_fx');complete(name)};
const repsDefault=(e,i,k)=>{const key=i+'-'+k;if(fx.reps[key]!=null)return fx.reps[key];const L=pastOf(e[0]);const s=L[0]&&L[0].sets.find(x=>x.k===k&&x.r!=null);if(s)return +s.r;const r=range(e[2]);return r.lo!=null?r.lo:10};
const draw=()=>{if(!fEl||!fx)return;const t=T(),L=W()[fx.d]||[],e=L[fx.i];if(!e){goNext();return}const n=+e[1]||1,d=t.done(fx.d);
  const bar=`<div class="txf-bar" aria-hidden="true">${L.map((x,j)=>{const tt=+x[1]||1;let c=0;for(let q=0;q<tt;q++)if(d[j+'-'+q])c++;return`<i class="${j===fx.i?'cur':''}${fx.skip.includes(j)?' sk':''}"><s style="--p:${(c/tt*100).toFixed(0)}%"></s></i>`}).join('')}</div>`;
  const top=`<div class="txf-top"><button class="txf-ib" data-f="min" aria-label="Minimize workout">${I.down}</button><div class="txf-tc"><span class="txf-clock">${clock(elapsed())}</span><span>${esc(short(fx.d))}</span></div><button class="txf-ib" data-f="end" aria-label="End workout">${I.x}</button></div>${bar}`;
  if(fx.ph==='rest'){const nx=firstOpen(fx.d,fx.skip),ne=nx?L[nx[0]]:null,lw=t.lw(),C=2*Math.PI*120;
    fEl.innerHTML=top+`<div class="txf-body rest"><span class="tx-eye">${fx.paused?'Paused':'Rest'}</span>
      <div class="txf-ring"><svg viewBox="0 0 280 280" aria-hidden="true"><circle cx="140" cy="140" r="120" class="r0"/><circle cx="140" cy="140" r="120" class="txf-rr rg" style="--c:${C.toFixed(1)}px" transform="rotate(-90 140 140)"/><circle cx="140" cy="140" r="120" class="txf-rr r1" style="--c:${C.toFixed(1)}px" transform="rotate(-90 140 140)"/></svg>
       <div class="txf-rt" role="timer" aria-live="off"><b>${clock(Math.ceil(restLeft()))}</b><span>${clock(fx.rTot)} rest</span></div></div>
      <div class="txf-rc"><button data-f="r-" aria-label="15 seconds less">−15</button><button class="pp" data-f="pause" aria-label="${fx.paused?'Resume':'Pause'}">${fx.paused?I.play:I.pause}</button><button data-f="r+" aria-label="15 seconds more">+15</button></div>
      ${ne?`<div class="txf-next"><span class="tx-eye">Up next</span><div><span class="txf-nth">${t.demoSvg(ne[0],.55,'','34 -14 176 170')}</span><div><b>${esc(ne[0])}</b><span>Set ${nx[1]+1} of ${ne[1]} · ${esc(ne[2])} reps${lw[ne[0]]?` · ${fmt(lw[ne[0]])} lb`:''}</span></div></div></div>`:''}
      </div><div class="txf-foot"><button class="txf-cta" data-f="skiprest">Skip rest</button><button class="txf-mini" data-f="restpref">${I.timer}Rest ${pref('rest',0)?clock(pref('rest',0)):'auto'}</button></div>`;
    tick();return}
  const k=fx.k,timed=t.isTimed(e),tsec=timed?t.secsOf(e[2]):0,r=rec(e),lw=t.lw(),w=lw[e[0]]??(r&&r.w?r.w:''),reps=repsDefault(e,fx.i,k),pv=prevText(e),pr=prOf(e[0]),bw=bodyweight(e);
  fEl.innerHTML=top+`<div class="txf-body work">
    <div class="txf-hd"><span class="tx-eye">Exercise ${fx.i+1} of ${L.length}</span><h2>${esc(e[0])}</h2>
     <div class="txf-sets" aria-label="Set ${k+1} of ${n}">${Array.from({length:n},(_,q)=>`<i class="${d[fx.i+'-'+q]?'on':''}${q===k?' cur':''}"></i>`).join('')}<span>Set ${k+1} of ${n}</span></div></div>
    <button class="txf-demo" data-f="demo" aria-label="Form guide for ${esc(e[0])}">${t.demoSvg(e[0],.55,'','34 -14 176 170')}<span>Form</span></button>
    ${timed&&tsec?`<div class="txf-big timed"><b>${clock(fx.timing?Math.ceil((fx.timing.end-Date.now())/1000):tsec)}</b><span>hold</span></div>`:
    `<div class="txf-big"><button data-f="rp-" aria-label="One rep less">${I.minus}</button><div><input class="txf-reps" type="number" inputmode="numeric" min="0" max="200" value="${reps}" aria-label="Reps done"><span>reps · target ${esc(e[2])}</span></div><button data-f="rp+" aria-label="One rep more">${I.plus}</button></div>
     <div class="txf-w"><button data-f="w-" aria-label="Less weight">${I.minus}</button><label><input class="txf-wt" type="number" inputmode="decimal" step="0.5" value="${esc(String(w))}" placeholder="${bw?'+0':'0'}" aria-label="Weight in lb"><span>${bw?'lb added':'lb'}</span></label><button data-f="w+" aria-label="More weight">${I.plus}</button></div>`}
    <div class="txf-info">${(()=>{const prS=pr?`<span class="txf-pr">${I.trophy}PR ${fmt(pr)} lb</span>`:'';
      if(r&&r.why){const same=!r.w||+w===r.w;return`<p class="txf-note${r.up?' up':r.down?' dn':''}">${r.up?'↑ ':r.down?'↓ ':''}${same?esc(r.why):`Try <b>${esc(r.t)}</b>. ${esc(r.why)}`}${!same?` <button data-f="use" data-v="${r.w}">Use ${fmt(r.w)}</button>`:''}</p>${prS?`<p class="txf-note">${prS}</p>`:''}`}
      return pv||pr?`<p class="txf-note">${pv?`Last · ${esc(pv)}`:''}${pv&&pr?' · ':''}${prS}</p>`:''})()}</div></div>
   </div>
   <div class="txf-foot">${(()=>{const nx=(()=>{for(let j=fx.i+1;j<L.length;j++)if(!fx.skip.includes(j))return L[j];return null})();return`<div class="txf-up">${nx?`<span>Next · <b>${esc(nx[0])}</b></span>`:'<span>Last exercise</span>'}</div>`})()}<button class="txf-cta" data-f="${timed&&tsec&&!fx.timing?'timer':'set'}">${timed&&tsec&&!fx.timing?'Start timer':fx.timing?'Done early':'Complete set'}</button>
    <div class="txf-row"><button data-f="undo" ${fx.undo.length?'':'disabled'}>${I.undo}Undo</button><button data-f="swap">${I.swap}Swap</button><button data-f="skip">${I.skip}Skip</button></div></div>`};
function fInput(e){const inp=e.target;if(!fx)return;if(inp.classList.contains('txf-reps'))fx.reps[fx.i+'-'+fx.k]=Math.max(0,parseInt(inp.value)||0);if(inp.classList.contains('txf-wt')){const ex=W()[fx.d][fx.i];T().setWeight(ex[0],inp.value)}saveFx()}
const doSet=(at)=>{if(!fx||fx.busy)return;const t=T(),L=W()[fx.d],e=L[fx.i];if(!e)return;fx.busy=1;setTimeout(()=>{if(fx)fx.busy=0},450);const vis=fEl&&!fx.min&&fEl.classList.contains('on');const ri=vis&&$('.txf-reps',fEl),wi=vis&&$('.txf-wt',fEl);const r0=rec(e);const reps=ri?Math.max(0,parseInt(ri.value)||0):(t.isTimed(e)?null:repsDefault(e,fx.i,fx.k));let w=wi?wi.value:t.lw()[e[0]];if((w==null||w==='')&&r0&&r0.w&&!t.isTimed(e))w=r0.w;
  if(wi)t.setWeight(e[0],w);const res=t.markSet(fx.d,fx.i,fx.k,true,{r:reps,w:w!==''&&w!=null?+w:null});fx.undo.push([fx.i,fx.k]);haptic('heavy');sound('up');
  if(fEl){const c=$('.txf-cta',fEl);if(c){c.classList.add('ok');c.innerHTML=I.check+'<span>Set logged</span>'}}
  if(res&&res.allDone){setTimeout(finishFx,520);return}const nx=firstOpen(fx.d,fx.skip);if(!nx){setTimeout(finishFx,520);return}
  fx.ph='rest';fx.rTot=restFor(e);fx.rEnd=(+at||Date.now())+fx.rTot*1000;fx.paused=false;saveFx();setTimeout(()=>{draw();try{T().laSync()}catch(_){}},RM()?0:420)};
function fClick(ev){const b=ev.target.closest('button');if(!b||!fx)return;const f=b.dataset.f,t=T(),L=W()[fx.d],e=L[fx.i];
  if(f==='min')return minimize();
  if(f==='end')return endAsk();
  if(f==='set')return doSet(Date.now());
  if(f==='timer'){const ts=t.secsOf(e[2]);fx.timing={end:Date.now()+ts*1000,tot:ts};saveFx();draw();haptic('med');return}
  if(f==='rp-'||f==='rp+'){const inp=$('.txf-reps',fEl);inp.value=Math.max(0,(parseInt(inp.value)||0)+(f==='rp+'?1:-1));fInput({target:inp});haptic('sel');return}
  if(f==='w-'||f==='w+'){const inp=$('.txf-wt',fEl),step=(t.prInc(e[0])>=10?5:2.5)*(f==='w+'?1:-1);inp.value=Math.max(0,Math.round(((parseFloat(inp.value)||0)+step)*10)/10);fInput({target:inp});haptic('sel');return}
  if(f==='use'){const inp=$('.txf-wt',fEl);inp.value=b.dataset.v;fInput({target:inp});haptic('sel');draw();return}
  if(f==='demo'){detailSheet(fx.d,fx.i);return}
  if(f==='swap'){swapSheet(fx.d,fx.i,()=>draw());return}
  if(f==='skip'){fx.skip.push(fx.i);haptic('sel');toast(`Skipped ${e[0]}`);goNext();return}
  if(f==='undo'){const u=fx.undo.pop();if(!u)return;t.markSet(fx.d,u[0],u[1],false);fx.i=u[0];fx.k=u[1];fx.ph='work';fx.timing=null;fx.skip=fx.skip.filter(x=>x!==u[0]);saveFx();haptic('sel');draw();toast('Set undone');return}
  if(f==='skiprest'){haptic('sel');goNext();return}
  if(f==='pause'){if(fx.paused){fx.rEnd=Date.now()+fx.pLeft*1000;fx.paused=false}else{fx.pLeft=restLeft();fx.paused=true}saveFx();haptic('sel');draw();try{T().laSync()}catch(_){}return}
  if(f==='r+'||f==='r-'){const d=f==='r+'?15:-15;if(fx.paused)fx.pLeft=Math.max(0,fx.pLeft+d);else fx.rEnd=Math.max(Date.now(),fx.rEnd+d*1000);fx.rTot=Math.max(15,fx.rTot+d);saveFx();haptic('sel');tick();try{T().laSync()}catch(_){}return}
  if(f==='restpref'){mgrSheet();return}
  if(f==='keep'){$('.txf-ask',fEl)&&$('.txf-ask',fEl).remove();return}
  if(f==='save'){haptic('sel');const n=fx.d;fx.min=true;saveFx();shut();showPill();toast(`${short(n)} saved. Resume any time today`);return}
  if(f==='finish'){haptic('med');return finishFx()}}
const endAsk=()=>{if(!fEl||$('.txf-ask',fEl))return;const pg=progOf(fx.d);const a=document.createElement('div');a.className='txf-ask';a.innerHTML=`<div class="txf-askc" role="alertdialog" aria-label="End workout"><b>End workout?</b><p>${pg.c} of ${pg.tot} sets logged. Everything you’ve logged is already saved.</p><button class="txf-cta" data-f="keep">Keep going</button><button class="tx-btn ghost wide" data-f="save">Save and exit</button><button class="tx-btn ghost wide danger" data-f="finish">Finish now</button></div>`;fEl.appendChild(a);haptic('warn')};

/* minimized workout: a slim bar above the tab bar */
const showPill=()=>{if(!fx||pill)return;document.body.classList.add('txpill-on');pill=document.createElement('button');pill.className='txpill';pill.setAttribute('aria-label','Resume workout');setTok(pill);pill.addEventListener('click',()=>{if(fx){fx.min=false;saveFx();open()}});document.body.appendChild(pill);updPill();requestAnimationFrame(()=>pill&&pill.classList.add('on'));if(!iv)startTick()};
const hidePill=()=>{document.body.classList.remove('txpill-on');if(!pill)return;const p=pill;pill=null;p.classList.remove('on');setTimeout(()=>p.remove(),RM()?0:260)};
const updPill=()=>{if(!pill||!fx)return;const L=W()[fx.d]||[],e=L[fx.i]||[''];const pg=progOf(fx.d);const rest=fx.ph==='rest';const left=rest?restLeft():0;
  const html=`<span class="txp-r" style="--p:${rest?(1-left/Math.max(1,fx.rTot)).toFixed(3):(pg.tot?pg.c/pg.tot:0).toFixed(3)}"><i></i></span><span class="txp-t"><b>${rest?(fx.paused?'Paused ':'Rest ')+clock(Math.ceil(left)):esc(e[0])}</b><small>${rest?'Up next in '+esc(short(fx.d)):`Set ${fx.k+1} of ${e[1]} · ${pg.c}/${pg.tot} sets`}</small></span><span class="txp-go">${I.chev}</span>`;
  if(pill._h!==html){pill._h=html;pill.innerHTML=html}};
/* Lock Screen / Dynamic Island (Live Activity) state. Clocks and countdowns are sent as timestamps,
   so the system keeps them live; the app only sends a new state when something actually changes. */
const setInfo=(i,k)=>{const t=T(),e=(W()[fx.d]||[])[i];if(!e)return{};const lw=t.lw(),r=rec(e),w=lw[e[0]]??(r&&r.w?r.w:''),timed=t.isTimed(e);
  return{exercise:e[0],setText:`Set ${k+1} of ${+e[1]||1}`,target:timed?String(e[2]):`${e[2]} reps${w!==''&&w!=null&&+w>0?` · ${fmt(+w)} lb`:''}`}};
const nextAfter=()=>{const L=W()[fx.d]||[],d=T().done(fx.d);for(let i=fx.i;i<L.length;i++){if(i!==fx.i&&fx.skip.includes(i))continue;for(let k=0;k<(+L[i][1]||0);k++){if(i===fx.i&&k<=fx.k)continue;if(!d[i+'-'+k])return[i,k]}}for(let i=0;i<fx.i;i++){if(fx.skip.includes(i))continue;for(let k=0;k<(+L[i][1]||0);k++)if(!d[i+'-'+k])return[i,k]}return null};
const liveState=()=>{if(!fx||fx.ph==='end'||fx.date!==today())return null;const L=W()[fx.d]||[],e=L[fx.i]||[''],pg=progOf(fx.d),t0=Math.round(fx.t0/1000);
  const base={mode:'workout',title:short(fx.d),clockStart:t0,clockText:'',setsDone:pg.c,setsTotal:pg.tot};
  if(fx.ph==='rest'){const nx=firstOpen(fx.d,fx.skip),si=nx?setInfo(nx[0],nx[1]):{};
    if(fx.paused)return{...base,...si,phase:'rest',paused:true,clockStart:null,clockText:clock(restLeft()),countdownEnd:null,countdownLabel:'Paused',detail:nx?`Rest paused · next ${si.exercise}`:'Rest paused'};
    return{...base,...si,phase:'rest',countdownStart:fx.rEnd/1000-fx.rTot,countdownEnd:fx.rEnd/1000,restSecs:fx.rTot,countdownLabel:'Rest',detail:nx?`Next: ${si.exercise} · ${si.setText}`:'Last set done'}}
  const cur=setInfo(fx.i,fx.k);
  if(fx.timing)return{...base,...cur,phase:'hold',countdownStart:fx.timing.end/1000-fx.timing.tot,countdownEnd:fx.timing.end/1000,restSecs:fx.timing.tot,countdownLabel:'Hold',detail:`${e[0]} · ${cur.setText}`};
  const na=nextAfter(),nx=na?setInfo(na[0],na[1]):null;
  return{...base,...cur,phase:'work',countdownEnd:null,countdownLabel:cur.setText,detail:`${e[0]} · ${cur.setText}`,restSecs:restFor(e),lastSet:!na,nextExercise:nx?nx.exercise:null,nextSetText:nx?nx.setText:null,nextTarget:nx?nx.target:null}};
const liveAction=(a,at)=>{if(!fx||fx.date!==today())return;at=+at||Date.now();
  if(a==='complete'&&fx.ph==='work'&&!fx.timing){const e=(W()[fx.d]||[])[fx.i];if(e&&T().isTimed(e)&&T().secsOf(e[2]))return;doSet(at)}
  else if(a==='add'&&fx.ph==='rest'){if(fx.paused)fx.pLeft+=15;else fx.rEnd+=15000;fx.rTot+=15;saveFx();if(fEl&&!fx.min)draw();else updPill()}
  else if(a==='skip'&&fx.ph==='rest'){goNext()}};

/* ---------------------------------------------------------------- workout complete */
const sessionOf=(name,date)=>{const L=W()[name]||[],d=store.get('w_'+date+name,{})||{},lg=store.get('wl_'+date+name,{})||{},lw=T().lw();let sets=0,reps=0,vol=0,est=false,exDone=0;
  L.forEach((e,i)=>{const n=+e[1]||0;let c=0;for(let k=0;k<n;k++){if(!d[i+'-'+k])continue;c++;sets++;const g=lg[i+'-'+k]||{},rg=range(e[2]);let r=g.r;if(r==null){r=T().isTimed(e)?0:(rg.hi||rg.lo||0);est=est||!T().isTimed(e)}const w=g.w!=null?+g.w:(parseFloat(lw[e[0]])||0);reps+=r;vol+=r*w}if(n&&c>=n)exDone++});
  if(!Object.keys(lg).length&&date!==today()){const WH=store.get('wh',{})||{};vol=0;L.forEach(e=>{const x=(WH[e[0]]||[]).find(y=>y.d===date);if(x){const rg=range(e[2]);vol+=(+x.w||0)*(+x.c||0)*(rg.hi||rg.lo||0)}});est=true}
  const st=+store.get('wst_'+date+name,0)||0,en=+store.get('wen_'+date+name,0)||0;return{sets,reps,vol,est,exDone,n:L.length,tot:L.reduce((a,e)=>a+(+e[1]||0),0),dur:st&&en&&en>st?en-st:0}};
const prevSession=name=>{const t=today();let best=null;try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!k.startsWith('cut_w_')||!k.endsWith(name))continue;const d=k.slice(6,16);if(d>=t||k!=='cut_w_'+d+name)continue;let o={};try{o=JSON.parse(localStorage.getItem(k)||'{}')}catch(_){}if(Object.values(o).some(Boolean)&&(!best||d>best))best=d}}catch(_){}return best?{d:best,...sessionOf(name,best)}:null};
let oEl=null;
const complete=(name,o={})=>{const t=T(),L=W()[name]||[],S0=sessionOf(name,today()),P=prevSession(name),full=S0.tot&&S0.sets>=S0.tot;
  const fxT0=fx&&fx.d===name?fx.t0:null,wst=+store.get('wst_'+today()+name,0)||0;const dur=S0.dur||(wst?Date.now()-wst:fxT0?Date.now()-fxT0:0);
  const prs=(store.get('prlog',[])||[]).filter(x=>x.d===today()&&L.some(e=>e[0]===x.n));const xp=(full?120:0)+S0.sets*5+prs.length*150;
  let lv=null;try{lv=window.DialedStats&&window.DialedStats.level()}catch(_){}
  const m=schedMap(),w0=monday(today());let planned=0,doneW=0;WK.forEach((dw,i)=>{const k=add(w0,i),n=(m[dw]||[])[0];if(n){planned++;if(dayState(k,n)==='done')doneW++}});
  const dl=(a,b,f)=>{if(b==null||!b)return'';const d=a-b;if(Math.abs(d)<1e-9)return`<em class="same">same as last time</em>`;return`<em class="${d>0?'up':'dn'}">${d>0?'+':'−'}${f(Math.abs(d))} vs last time</em>`};
  if(oEl)oEl.remove();oEl=document.createElement('div');oEl.className='txo';oEl.setAttribute('role','dialog');oEl.setAttribute('aria-modal','true');oEl.setAttribute('aria-label','Workout complete');setTok(oEl);
  const C=2*Math.PI*54,lvP=lv?Math.min(1,lv.cur/(lv.span||1)):0,lvFrom=lv?Math.max(0,(lv.cur-xp)/(lv.span||1)):0;
  oEl.innerHTML=`<div class="txo-in"><div class="txo-lines" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="none"><path d="M-20 180C90 110 170 270 280 190S420 80 440 110"/><path class="b" d="M-20 640C100 580 190 720 300 650S410 560 440 600"/></svg></div>
   <button class="xb" data-o="close" aria-label="Close">${I.x}</button>
   <div class="txo-hd"><div class="txo-badge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" class="r0"/><circle cx="60" cy="60" r="54" class="r1" style="--c:${C.toFixed(1)}px;--off:${(C*(1-(S0.tot?S0.sets/S0.tot:0))).toFixed(1)}px" transform="rotate(-90 60 60)"/></svg>${full?I.check:`<b>${S0.sets}<small>/${S0.tot}</small></b>`}</div>
    <span class="tx-eye">${full?'Workout complete':'Workout saved'} · ${fd(today(),{weekday:'long',month:'short',day:'numeric'})}</span><h2>${esc(short(name))}</h2></div>
   <div class="txo-grid">
    <div style="--i:0"><span>Duration</span><b>${dur?fmtDur(dur):'–'}</b>${full&&P&&P.dur&&dur?dl(dur/6e4,P.dur/6e4,v=>Math.round(v)+' min'):''}</div>
    <div style="--i:1"><span>Volume${S0.est?' (est.)':''}</span><b data-cu="${Math.round(S0.vol)}">${fmtK(S0.vol)}<small>lb</small></b>${full&&P?dl(S0.vol,P.vol,fmtK):''}</div>
    <div style="--i:2"><span>Exercises</span><b>${S0.exDone}<small>/${S0.n}</small></b></div>
    <div style="--i:3"><span>Sets · reps</span><b>${S0.sets}<small> · ${S0.reps}</small></b></div>
   </div>
   ${prs.length?`<div class="txo-prs" style="--i:4"><span class="tx-eye">${prs.length} personal record${prs.length===1?'':'s'}</span>${prs.map(p=>`<div><span>${I.trophy}</span><b>${esc(p.n)}</b><em>${fmt(p.w)} lb</em></div>`).join('')}</div>`:''}
   <div class="txo-xp" style="--i:5"><div><span class="tx-eye">XP earned</span><b>+${fmt(xp)}</b></div>${lv?`<div class="txo-lv"><span class="tx-eye">Level ${lv.lvl}${lv.title?' · '+esc(lv.title):''}</span><div class="txo-bar"><i style="--a:${(lvFrom*100).toFixed(1)}%;--p:${(lvP*100).toFixed(1)}%"></i></div><span class="txo-sm">${fmt(lv.toNext||0)} XP to Level ${lv.lvl+1}</span></div>`:''}</div>
   <div class="txo-wk" style="--i:6"><span class="tx-eye">This week</span><div>${WK.map((dw,i)=>{const k=add(w0,i),n=(m[dw]||[])[0],st=dayState(k,n);return`<i class="${st}${k===today()?' now':''}"><b>${dw[0]}</b></i>`}).join('')}</div><span class="txo-sm">${doneW} of ${planned} planned workouts done${doneW>=planned&&planned?' · week complete':''}</span></div>
   <div class="txo-act" style="--i:7"><button class="tx-btn ghost" data-o="story">${I.share}Share</button>${t.coolList(name)&&!t.coolDone(name)?`<button class="tx-btn ghost" data-o="cool">${I.leaf}Cooldown</button>`:''}<button class="tx-btn" data-o="close">Done</button></div></div>`;
  document.body.appendChild(oEl);requestAnimationFrame(()=>oEl&&oEl.classList.add('on'));if(!o.review){haptic('ok');sound('win')}
  oEl.addEventListener('click',e=>{const b=e.target.closest('[data-o]');if(!b)return;const a=b.dataset.o;if(a==='close'){oEl.classList.remove('on');const el=oEl;oEl=null;setTimeout(()=>el.remove(),RM()?0:300);render();return}
    if(a==='cool'){const el=oEl;oEl=null;el.remove();t.openCool(name);return}if(a==='story')story(name,{S0,P,prs,xp,dur,lv,doneW,planned})});
  render()};

/* 9:16 workout story in the equipped skin */
const story=async(name,R)=>{const t=skinTok(),st=t.light?MONO_D:t.st;try{await Promise.all([document.fonts.load('400 120px DialedDisplay'),document.fonts.load('600 40px "Fira Sans"')])}catch(_){}
  const c=document.createElement('canvas');c.width=1080;c.height=1920;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,1920);g.addColorStop(0,'#0A0B0E');g.addColorStop(1,'#050608');x.fillStyle=g;x.fillRect(0,0,1080,1920);
  const rgb=getComputedStyle(document.documentElement).getPropertyValue('--lvg').trim()||'255,255,255';
  const glow=(y,amp,col,w,bl)=>{x.save();x.strokeStyle=col;x.lineWidth=w;x.shadowColor=col;x.shadowBlur=bl;x.beginPath();x.moveTo(-40,y);x.bezierCurveTo(260,y-amp,520,y+amp*1.4,760,y-amp*.3);x.bezierCurveTo(900,y-amp,1000,y-amp*.6,1120,y-amp*.2);x.stroke();x.restore()};
  glow(520,120,`rgba(${rgb},.9)`,4,40);glow(548,90,`rgba(${rgb},.3)`,2,0);glow(1500,100,`rgba(${rgb},.65)`,3,30);
  const metal=(x0,y0,x1,y1)=>{const m=x.createLinearGradient(x0,y0,x1,y1);m.addColorStop(0,st[0]);m.addColorStop(.35,st[1]);m.addColorStop(.6,st[3]);m.addColorStop(.8,st[2]);m.addColorStop(1,st[1]);return m};
  x.fillStyle=metal(80,120,560,200);x.font='400 76px DialedDisplay';x.fillText('DIALED',80,180);
  x.fillStyle='rgba(255,255,255,.6)';x.font='600 34px "Fira Sans"';x.fillText('WORKOUT COMPLETE  ·  '+fd(today(),{weekday:'short',month:'short',day:'numeric'}).toUpperCase(),80,250);
  x.fillStyle='#fff';let fs=150;x.font=`400 ${fs}px DialedDisplay`;const title=short(name).toUpperCase();while(x.measureText(title).width>920&&fs>80){fs-=8;x.font=`400 ${fs}px DialedDisplay`}x.fillText(title,76,640);
  x.fillStyle=metal(80,720,900,1000);x.font='400 300px DialedDisplay';const vv=fmtK(R.S0.vol);x.fillText(vv,70,1010);const ww=x.measureText(vv).width;
  x.fillStyle='rgba(255,255,255,.85)';x.font='600 46px "Fira Sans"';x.fillText('LB',100+ww,900);x.fillStyle='rgba(255,255,255,.5)';x.font='400 40px "Fira Sans"';x.fillText('LIFTED',100+ww,956);
  const cells=[['DURATION',R.dur?fmtDur(R.dur).toUpperCase():'–'],['SETS',String(R.S0.sets)],['REPS',String(R.S0.reps)],['XP',`+${fmt(R.xp)}`]];
  cells.forEach(([l,v],i)=>{const cx=80+(i%2)*470,cy=1110+Math.floor(i/2)*220;x.strokeStyle='rgba(255,255,255,.1)';x.lineWidth=2;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+420,cy);x.stroke();x.fillStyle='rgba(255,255,255,.5)';x.font='600 30px "Fira Sans"';x.fillText(l,cx,cy+56);x.fillStyle='#fff';x.font='400 100px DialedDisplay';x.fillText(v,cx,cy+165)});
  let y=1620;if(R.prs.length){x.fillStyle=metal(80,y-40,600,y);x.font='600 34px "Fira Sans"';x.fillText(`${R.prs.length} PERSONAL RECORD${R.prs.length===1?'':'S'}`,80,y);y+=56;x.fillStyle='#fff';x.font='400 52px DialedDisplay';R.prs.slice(0,2).forEach(p=>{x.fillText(`${p.n.toUpperCase()}  ${fmt(p.w)} LB`.slice(0,34),80,y);y+=62})}
  else{x.fillStyle='rgba(255,255,255,.6)';x.font='600 30px "Fira Sans"';x.fillText(`${R.doneW} OF ${R.planned} WORKOUTS THIS WEEK`,80,y)}
  x.fillStyle='rgba(255,255,255,.4)';x.font='600 28px "Fira Sans"';x.fillText('TRACKED WITH DIALED'+(t.name!=='DIALED'&&t.name!=='Color'?'  ·  '+t.name.toUpperCase()+' SKIN':''),80,1840);
  const url=c.toDataURL('image/png'),b64=url.split(',')[1],fname='dialed-workout.png';
  try{const C=window.Capacitor;if(C&&C.isNativePlatform&&C.isNativePlatform()&&C.Plugins&&C.Plugins.Filesystem&&C.Plugins.Share){const w=await C.Plugins.Filesystem.writeFile({path:fname,data:b64,directory:'CACHE'});await C.Plugins.Share.share({title:'My DIALED workout',files:[w.uri],dialogTitle:'Share your workout'});(window.dtrack||function(){})('progress_card_shared',{kind:'workout'});return}}catch(e){if(/cancel/i.test(String(e&&e.message)))return}
  try{const blob=await(await fetch(url)).blob(),file=new File([blob],fname,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'My DIALED workout'});return}}catch(e){if(e&&e.name==='AbortError')return}
  sheet('Your story',`<img class="tx-story" src="${url}" alt="Workout summary story"><p class="tx-sub">Press and hold the image to save it, then add it to your Instagram Story.</p>`,{full:true,foot:`<a class="tx-btn wide" href="${url}" download="${fname}">${I.share}Save image</a>`})};

/* ---------------------------------------------------------------- lifecycle */
const boot=()=>{if(!T()||!document.getElementById('trlift')){setTimeout(boot,300);return}mount();
  if(fx&&(fx.date!==today()||fx.ph==='end'||!W()[fx.d])){fx=null;store.del('tx_fx')}
  if(fx){fx.min=true;saveFx();showPill()}
  new MutationObserver(()=>applySkin()).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-skin','data-theme','style']});
  /* re-render when the Train tab opens or the plan changes elsewhere */
  const nav=document.querySelector('nav');let was=false;const upd=()=>{const b=document.querySelector('nav [data-t][aria-selected=true]'),on=!!b&&b.dataset.t==='train';document.documentElement.classList.toggle('tx2tab',on);if(on&&!was){selKey=null;render()}was=on};
  if(nav)new MutationObserver(upd).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-selected']});upd();
  const ex=document.getElementById('exlist');if(ex){let tm=0;new MutationObserver(()=>{clearTimeout(tm);tm=setTimeout(()=>{if(!sheetEl&&document.documentElement.classList.contains('tx2tab'))render()},60)}).observe(ex,{childList:true})}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(fx&&fx.date!==today()){fx=null;store.del('tx_fx');hidePill()}tick()}})};
document.addEventListener('click',e=>{const p=e.target.closest('header .flpill');if(!p||!document.documentElement.classList.contains('tx2tab')||!document.querySelector('#train [data-tm=lift][aria-selected=true]'))return;e.preventDefault();e.stopImmediatePropagation();mgrSheet()},true);
window.TX2={focus,liveState,liveAction,complete,refresh:()=>render(),_fx:()=>fx};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

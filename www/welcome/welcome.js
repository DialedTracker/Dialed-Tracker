/* DIALED premiere: the one-time film that plays after a subscription is verified.
   One pre-rendered picture (film.mp4, silent) and two finished mixes of the same score: a male and a female
   narrator (vo_m.mp3 / vo_f.mp3), chosen from the sex picked in setup. The audio is the master clock and
   the picture follows it. Anything failing ends it and goes straight into the app: it never blocks access. */
(function(){
'use strict';
const BASE='welcome/', LEN=46.0, BTN=42.4;
const CUES=[[2.6,'Welcome to Dialed.'],[6.0,'Introducing a better way to become your best.'],[9.8,'Train with purpose.'],[13.2,'Fuel your potential.'],
 [17.6,'Go further.'],[22.4,'See your progress like never before.'],[29.2,'Everything you need.'],[31.3,'Beautifully connected.'],[33.4,'Designed around you.'],
 [36.8,'This is your new standard.'],[39.4,'This is Dialed.']];
const CAPEND=[4.1,9.0,11.6,14.8,19.0,25.2,30.9,33.0,35.3,38.9,41.3];
const HAP=[[2.6,'l'],[9.8,'t'],[13.2,'t'],[17.6,'t'],[22.4,'t'],[29.2,'m'],[36.8,'h'],[39.4,'s']];
const store={get:(k,d)=>{try{const v=localStorage.getItem('dw_'+k);return v==null?d:v}catch(_){return d}},set:(k,v)=>{try{localStorage.setItem('dw_'+k,v)}catch(_){}}};
let V=null,A={},live=false;
const vid=()=>{if(!V){V=document.createElement('video');V.muted=true;V.playsInline=true;V.setAttribute('playsinline','');V.setAttribute('webkit-playsinline','');V.preload='auto';V.src=BASE+'film.mp4'}return V};
const aud=k=>{if(!A[k]){const a=new Audio();a.preload='auto';a.setAttribute('playsinline','');a.src=BASE+'vo_'+k+'.mp3';A[k]=a}return A[k]};
/* the narrator follows the sex chosen in setup (male: Jacob, female: Jessica); the voice button only changes this playback */
const pickVoice=sex=>sex==='m'?'m':'f';
function preload(sex){try{const v=vid();if(v.readyState<2)v.load();aud(pickVoice(sex)).load()}catch(_){}}
/* inside the purchase tap: lets the browser start sound later without a second tap */
function prime(sex){try{if(live)return;const a=aud(pickVoice(sex));a.muted=true;const p=a.play();if(p&&p.then)p.then(()=>{if(!live){a.pause();try{a.currentTime=0}catch(_){}}a.muted=false}).catch(()=>{a.muted=false});
  const v=vid();const q=v.play();if(q&&q.then)q.then(()=>{if(!live){v.pause();try{v.currentTime=0}catch(_){}}}).catch(()=>{})}catch(_){}}
const cl=x=>x<0?0:x>1?1:x;

function play(o){o=o||{};const done=typeof o.onDone==='function'?o.onDone:()=>{};let ended=false;
 const end=()=>{if(ended)return;ended=true;live=false;try{done()}catch(_){}};
 try{return run(o,end)}catch(e){end();return {stop:end}}}

function run(o,end){
 const rm=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const ev=(n,p)=>{try{window.dtrack&&window.dtrack(n,p||{})}catch(_){}};
 const sex=(o.plan&&o.plan.sex)||o.sex||'';
 let voice=pickVoice(sex);
 const hap=k=>{if(o.haptics===false)return;try{const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;
  if(H){if(k==='s')H.notification({type:'SUCCESS'});else H.impact({style:k==='h'?'HEAVY':k==='m'?'MEDIUM':'LIGHT'})}else if(navigator.vibrate)navigator.vibrate(k==='t'?6:k==='l'?9:k==='m'?14:k==='h'?22:[16,40,12])}catch(_){}};
 const el=document.createElement('div');el.id='dw';el.setAttribute('role','dialog');el.setAttribute('aria-label','Welcome to DIALED');
 el.innerHTML=`<div class="dw-film"></div>
<div class="dw-still" aria-hidden="true"></div>
<div class="dw-cap" aria-live="polite"></div><div class="dw-tap">Tap for sound</div>
<div class="dw-ui"><button data-a="cc" aria-label="Captions" aria-pressed="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.5a2 2 0 1 0 0 3M16.5 10.5a2 2 0 1 0 0 3"/></svg></button><button data-a="snd" aria-label="Sound" aria-pressed="true"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path data-w d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button><button data-a="skip">Skip</button></div>
<button class="dw-go" type="button">ENTER DIALED</button>`;
 document.body.appendChild(el);live=true;
 const q=s=>el.querySelector(s),film=q('.dw-film'),cap=q('.dw-cap'),tap=q('.dw-tap'),go=q('.dw-go'),ui=q('.dw-ui');
 const v=vid();if(!rm)q('.dw-film').appendChild(v);
 if(rm){q('.dw-still').classList.add('on');film.classList.add('on');}
 let a=aud(voice);
 let cc=store.get('cc','0')==='1',snd=store.get('snd','1')!=='0';
 const syncUI=()=>{q('[data-a=cc]').setAttribute('aria-pressed',cc);q('[data-a=snd]').setAttribute('aria-pressed',snd);q('[data-a=snd] [data-w]').style.display=snd?'':'none'};syncUI();
 a.muted=!snd;try{a.currentTime=0;v.currentTime=0}catch(_){}

 /* clock: the narration is the master; the picture is nudged to it. A frame clock covers late or blocked audio */
 let rate=1,shown=false,base=0,t0=0,started=false,audOK=false,raf=0,finished=false,paused=false,capTxt='';const fired=new Set();
 const now=()=>performance.now()/1000;
 let lastA=-1;const clock=()=>{let t=base+(now()-t0);if(audOK&&!a.paused&&!a.ended&&!a.seeking){const at=a.currentTime;if(at!==lastA){lastA=at;const e=at-t;if(Math.abs(e)>1.2){base=at;t0=now();t=at}else if(Math.abs(e)>.03){base+=e*.12;t+=e*.12}}}return t};
 const startAudio=()=>{try{const t=clock();if(Math.abs(a.currentTime-t)>.15)a.currentTime=t;const p=a.play();if(p&&p.then)p.then(()=>{audOK=true;tap.style.opacity=0}).catch(()=>{tap.style.opacity=snd?1:0});else audOK=true}catch(_){}};
 const startVideo=()=>{if(rm)return;try{const p=v.play();if(p&&p.catch)p.catch(()=>{})}catch(_){}};
 function tick(){if(finished)return;if(paused){raf=requestAnimationFrame(tick);return}
  const t=clock();
  if(!rm&&v.readyState>=2){const d=v.currentTime-Math.min(t,LEN-.05);
   if(Math.abs(d)>.7&&!v.seeking){try{v.currentTime=Math.min(t,LEN-.05)}catch(_){}}
   else{/* stay at normal speed unless clearly out of step: constant rate changes make iPhone video stutter */
    const r=Math.abs(d)<.08?1:(d>0?.97:1.03);if(r!==rate&&(r===1||Math.abs(d)>.12)){rate=r;try{v.playbackRate=r}catch(_){}}}
   if(v.paused&&t<LEN-.1)startVideo();
   if(!shown&&!v.paused&&v.currentTime>.04){shown=true;film.classList.add('on')}}
  if(rm){const s=q('.dw-still');s.dataset.k=t<29?'a':t<36.6?'b':'c'}
  {const o=t>.6?'1':'0';if(ui.style.opacity!==o)ui.style.opacity=o}
  let line='';if(cc)for(let i=0;i<CUES.length;i++){if(t>=CUES[i][0]&&t<CAPEND[i]){line=CUES[i][1];break}}
  if(line!==capTxt){capTxt=line;if(line){cap.textContent=line;cap.style.opacity=1}else cap.style.opacity=0}
  for(const [ht,k] of HAP){if(t>=ht&&t<ht+.4&&!fired.has(ht)){fired.add(ht);hap(k)}}
  if(t>=BTN&&!go.classList.contains('on')){go.classList.add('on');q('[data-a=skip]').style.visibility='hidden'}
  raf=requestAnimationFrame(tick)}
 const begin=()=>{if(started)return;started=true;ev('welcome_video_started',{voice});base=0;t0=now();startVideo();startAudio();raf=requestAnimationFrame(tick)};
 const ready=()=>(rm||v.readyState>=3)&&a.readyState>=3;
 if(ready())begin();else{const chk=()=>{if(ready())begin()};v.addEventListener('canplaythrough',chk);a.addEventListener('canplaythrough',chk);try{v.load()}catch(_){}try{a.load()}catch(_){}
  setTimeout(()=>{if(!started){if(!rm&&v.readyState<2){finish('fail');return}begin()}},2600)}
 a.addEventListener('canplay',()=>{if(started&&!audOK)startAudio()});
 /* if one narration file is missing, use the other rather than play the film silent */
 const onAErr=()=>{const other=voice==='m'?'f':'m';if(a._dwFailed)return;a._dwFailed=1;voice=other;a=aud(other);a.muted=!snd;a.addEventListener('canplay',()=>{if(started&&!audOK)startAudio()});syncUI();try{a.load()}catch(_){}if(started)startAudio()};
 a.addEventListener('error',onAErr);
 v.addEventListener('error',()=>{if(!started)finish('fail')});
 const onVis=()=>{if(document.hidden){paused=true;base=clock();try{a.pause();v.pause()}catch(_){}}else if(paused){paused=false;t0=now();startAudio();startVideo()}};
 document.addEventListener('visibilitychange',onVis);

 /* a slow, even fade of the sound: iPhones ignore an audio element's volume, so it goes through a gain stage */
 function fadeOut(sec){const stop=()=>{try{a.pause()}catch(_){}};
  try{const C=window.AudioContext||window.webkitAudioContext;if(C&&!a.paused){let ctx=a._dwCtx,g=a._dwGain;
    if(!g){ctx=a._dwCtx=new C();const src=ctx.createMediaElementSource(a);g=a._dwGain=ctx.createGain();src.connect(g);g.connect(ctx.destination)}
    try{ctx.resume()}catch(_){}const t=ctx.currentTime;g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(1,t);g.gain.setTargetAtTime(0,t,sec/4.5);
    setTimeout(()=>{stop();try{g.gain.cancelScheduledValues(ctx.currentTime);g.gain.setValueAtTime(1,ctx.currentTime)}catch(_){}},sec*1000+120);return}}catch(_){}
  const v0=a.volume,n=Math.round(sec*25);let k=0;const iv=setInterval(()=>{k++;try{a.volume=Math.max(0,v0*Math.pow(1-k/n,2))}catch(_){}if(k>=n){clearInterval(iv);stop();try{a.volume=v0}catch(_){}}},40)}
 function finish(fast){if(finished)return;finished=true;if(fast==='fail')ev('welcome_video_failed',{});else if(fast)ev('welcome_video_skipped',{at:Math.round(clock())});else ev('welcome_video_completed',{});live=false;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',onVis);
  fadeOut(fast?1.2:3.2);try{v.pause()}catch(_){}
  el.classList.add('dw-out');setTimeout(()=>{try{v.remove()}catch(_){}el.remove();end()},fast?650:1000)}
 el.addEventListener('click',e=>{const b=e.target.closest('button');
  if(!b){if(!audOK&&snd)startAudio();return}
  if(b===go){hap('m');ev('enter_dialed_pressed',{});finish(false);return}
  const k=b.dataset.a;
  if(k==='skip'){hap('l');finish(true)}
  else if(k==='cc'){cc=!cc;store.set('cc',cc?'1':'0');syncUI()}
  else if(k==='snd'){snd=!snd;store.set('snd',snd?'1':'0');a.muted=!snd;if(snd&&!audOK)startAudio();tap.style.opacity=0;syncUI()}
  else if(k==='voice'){const t=clock();try{a.pause()}catch(_){}voice=voice==='m'?'f':'m';a=aud(voice);a.muted=!snd;audOK=false;try{a.currentTime=t}catch(_){}startAudio();syncUI()}});
 setTimeout(()=>{if(!finished&&!started)finish('fail')},9000);setTimeout(()=>{if(!shown){shown=true;film.classList.add('on')}},3500);
 const h={stop:()=>finish(true),seek:t=>{base=t;t0=now();try{a.currentTime=t;v.currentTime=t}catch(_){}}};window.DialedWelcome.current=h;return h}
window.DialedWelcome={play,preload,prime,duration:LEN};
})();

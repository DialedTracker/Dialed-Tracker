/* DIALED design system: interaction layer.
   - Key numbers (Today legend, streak, weight, calories left, macros) glide to their new value instead of jumping.
   - A light selection haptic on tab changes, a firmer one on the main actions.
   Everything respects Reduce Motion, and nothing here changes what the app stores or does. */
(function(){
'use strict';
var RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)');
var last={};
var SEL=['#today .fllg b','#today .flst .v b','#meals .fdhl b','#meals .fdmb .t b'];
function num(t){var m=String(t).replace(/,/g,'').match(/-?\d+(\.\d+)?/);return m?parseFloat(m[0]):null}
function dec(t){var m=String(t).replace(/,/g,'').match(/\.(\d+)/);return m?m[1].length:0}
function key(el,i){return SEL.find(function(s){return el.matches(s)})+'#'+i}
function animate(el,from,to,d,first){
  var node=null;for(var c=el.firstChild;c;c=c.nextSibling){if(c.nodeType===3&&/\d/.test(c.textContent)){node=c;break}}
  if(!node)return;var tmpl=node.textContent,pre=tmpl.match(/^[^\d-]*/)[0],suf=tmpl.replace(/^[^\d-]*-?[\d,]*(\.\d+)?/,'');
  var nf=(window.__dsNF=window.__dsNF||{})[d]||(window.__dsNF[d]=new Intl.NumberFormat(undefined,{minimumFractionDigits:d,maximumFractionDigits:d}));var big=Math.abs(to)>=1000||/,/.test(tmpl);var fmt=function(v){var s=v.toFixed(d);if(big)s=nf.format(Number(s));return pre+s+suf};
  var t0=performance.now(),dur=first?700:520;
  node.textContent=fmt(from);
  function step(now){var k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);node.textContent=fmt(from+(to-from)*e);if(k<1)requestAnimationFrame(step);else node.textContent=tmpl}
  requestAnimationFrame(step)}
function sweep(){
  if(RM&&RM.matches)return;
  SEL.forEach(function(s){document.querySelectorAll(s).forEach(function(el,i){
    if(!el.offsetParent)return;var k=key(el,i),v=num(el.textContent);if(v==null)return;
    var prev=last[k];last[k]=v;if(el.__dsDone===v)return;el.__dsDone=v;
    if(prev===undefined){if(v!==0)animate(el,0,v,dec(el.textContent),true);return}
    if(prev!==v)animate(el,prev,v,dec(el.textContent),false)})})}
var queued=0;function soon(){if(queued)return;queued=requestAnimationFrame(function(){queued=0;sweep()})}
function watch(){['flTop','meals'].forEach(function(id){var n=document.getElementById(id);if(n)new MutationObserver(soon).observe(n,{childList:true,subtree:true})});soon()}
/* haptics: through the app's Capacitor plugin when present */
function hap(kind){try{var H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Haptics;if(!H)return;if(kind==='sel'){if(H.selectionStart){H.selectionStart();H.selectionChanged();H.selectionEnd()}else H.impact({style:'LIGHT'})}else H.impact({style:kind==='m'?'MEDIUM':'LIGHT'})}catch(_){}}
document.addEventListener('click',function(e){
  var t=e.target.closest&&e.target.closest('body>nav [data-t]');if(t&&t.getAttribute('aria-selected')!=='true'){hap('sel');setTimeout(soon,60);return}
  if(e.target.closest&&e.target.closest('.fdlogbtn,#todaywo .playbtn'))hap('m');
},true);

/* ---------- illuminated-line power-up wave (used by the skin unlock) ---------- */
var WAVE_SEL=['header .flhd','header .gearb','header .flpill','section.on .card','section.on .flpair','section.on #todaywo','section.on .flq button','section.on .fdlogbtn','section.on .fdq3','section.on .fdlist','section.on #cadjnote','section.on .trseg','section.on #days button','section.on .btn','section.on .flring','section.on .fdhero','body>nav [data-t]'];
var TEXT_SEL='header .flhd,section.on .flring,section.on .fdhero';
function waveTargets(){var seen=new Set(),out=[];WAVE_SEL.forEach(function(s){document.querySelectorAll(s).forEach(function(el){if(seen.has(el))return;seen.add(el);var r=el.getBoundingClientRect();if(r.width<4||r.bottom<0||r.top>innerHeight)return;out.push({el:el,cx:r.left+r.width/2,cy:r.top+Math.min(r.height/2,60),lit:false})})});return out}
function ignite(t){var el=t.el;if(el.matches(TEXT_SEL)){el.classList.remove('ds-powt');void el.offsetWidth;el.classList.add('ds-powt');setTimeout(function(){el.classList.remove('ds-powt')},900);return}
  var cs=getComputedStyle(el),fix=cs.position==='static';if(fix)el.style.position='relative';
  var sp=document.createElement('span');sp.className='ds-pl';sp.setAttribute('aria-hidden','true');el.appendChild(sp);
  setTimeout(function(){sp.remove();if(fix)el.style.position=''},1100)}
window.DSWave={create:function(o){
  var x=o.x,y=o.y,g=o.glow||'255,255,255',D=o.duration||1.6,ov=o.overlays||[];
  var Rmax=Math.max(Math.hypot(x,y),Math.hypot(innerWidth-x,y),Math.hypot(x,innerHeight-y),Math.hypot(innerWidth-x,innerHeight-y))+140;
  var ring=document.createElement('div');ring.className='ds-ring';document.body.appendChild(ring);
  var T=waveTargets(),fin=false;
  function render(e){if(fin)return;var p=Math.max(0,Math.min(1,e/D)),R=Rmax*(1-Math.pow(1-p,2.1));
    var m='radial-gradient(circle at '+x+'px '+y+'px, transparent '+Math.max(0,R-40).toFixed(0)+'px, #000 '+(R+70).toFixed(0)+'px)';
    ov.forEach(function(el){if(!el)return;el.style.webkitMaskImage=m;el.style.maskImage=m});
    var a=p<.72?1:1-(p-.72)/.28;
    ring.style.background='radial-gradient(circle at '+x+'px '+y+'px, rgba('+g+',0) '+Math.max(0,R-30).toFixed(0)+'px, rgba('+g+','+(.10*a).toFixed(3)+') '+Math.max(0,R-10).toFixed(0)+'px, rgba('+g+','+(.9*a).toFixed(3)+') '+R.toFixed(0)+'px, rgba('+g+','+(.16*a).toFixed(3)+') '+(R+3).toFixed(0)+'px, rgba('+g+',0) '+(R+44).toFixed(0)+'px)';
    T.forEach(function(t){if(!t.lit&&Math.hypot(t.cx-x,t.cy-y)<=R){t.lit=true;ignite(t)}});
    if(p>=1)done()}
  function done(){if(fin)return;fin=true;ring.remove();T.forEach(function(t){if(!t.lit){t.lit=true}})}
  return {render:render,done:done,duration:D}}};
/* ---------- occasional light sweeps ---------- */
function sheen(el){if(!el||(RM&&RM.matches)||!el.offsetParent)return;var cs=getComputedStyle(el),fix=cs.position==='static';if(fix)el.style.position='relative';
  var s=document.createElement('span');s.className='ds-sheen';s.setAttribute('aria-hidden','true');el.appendChild(s);setTimeout(function(){s.remove();if(fix)el.style.position=''},1400)}
window.DSSheen=sheen;
function sweepPremium(){var sel=['section.on #todaywo .playbtn','section.on .fdlogbtn','section.on .btn.p'];for(var i=0;i<sel.length;i++){var e=document.querySelector(sel[i]);if(e&&e.offsetParent){sheen(e);break}}
  var c=document.querySelector('section.on #todaywo, section.on .flpair');if(c)setTimeout(function(){sheen(c)},160)}
window.DSSweep=sweepPremium;setTimeout(sweepPremium,1100);
/* after a finished workout or a milestone screen closes */
['party','daydone'].forEach(function(id){var n=document.getElementById(id);if(!n)return;var was=!n.hidden;new MutationObserver(function(){var now=!n.hidden;if(was&&!now)setTimeout(sweepPremium,250);was=now}).observe(n,{attributes:true,attributeFilter:['hidden','class','style']})});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();

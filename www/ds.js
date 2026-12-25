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
  var fmt=function(v){var s=v.toFixed(d);if(Math.abs(to)>=1000||/,/.test(tmpl))s=Number(s).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});return pre+s+suf};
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
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();

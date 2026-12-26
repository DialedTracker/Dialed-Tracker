/* DIALED analytics: first-party product events → Supabase `events` (insert only).
   - Queued on the phone and sent in small batches, so nothing is lost offline or when the app closes.
   - Every event carries its own id: a retried upload can never count twice.
   - env: 'dev' in browsers/previews, 'test' for owners, TestFlight/sandbox and store-less builds, 'prod' otherwise.
   - Never sends health data, food, weights, photos, names, emails or payment details (only the allowed props below).
   - Off switch: Settings › Privacy › Share usage analytics (clears the queue too). */
(function(){
'use strict';
var Q='dl_evq',AID='dl_aid',OFF='cut_analyticsOff',MAX=400,BATCH=50;
var L=window.localStorage;
function get(k,d){try{var v=L.getItem(k);return v==null?d:v}catch(_){return d}}
function set(k,v){try{L.setItem(k,v)}catch(_){}}
function uuid(){try{if(crypto.randomUUID)return crypto.randomUUID()}catch(_){}
  var b=new Uint8Array(16);try{crypto.getRandomValues(b)}catch(_){for(var i=0;i<16;i++)b[i]=Math.random()*256|0}
  b[6]=b[6]&15|64;b[8]=b[8]&63|128;var h=[].map.call(b,function(x){return(x+256).toString(16).slice(1)}).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)}
var aid=get(AID,'');if(!aid){aid=uuid();set(AID,aid)}
function native(){try{var C=window.Capacitor;return !!(C&&C.isNativePlatform&&C.isNativePlatform())}catch(_){return false}}
function platform(){try{return native()?window.Capacitor.getPlatform():'web'}catch(_){return 'web'}}
var ver='';try{var A=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.App;if(A&&A.getInfo)A.getInfo().then(function(i){ver=String(i.version||'')+(i.build?'('+i.build+')':'')}).catch(function(){})}catch(_){}
function env(){if(!native())return 'dev';
  try{if(JSON.parse(get('cut_owner','0')))return 'test'}catch(_){}
  if(get('dl_sandbox','')==='1')return 'test';
  if(window.DIALED_TEST_BUILD)return 'test';return 'prod'}
function off(){try{return JSON.parse(get(OFF,'false'))===true}catch(_){return false}}
/* only short, non-personal values: numbers, booleans, and short labels */
var DENY=/name|email|phone|weight|food|meal_name|photo|note|text|address|lat|lng|card|token/i;
function clean(p){var o={};if(!p||typeof p!=='object')return o;var n=0;
  for(var k in p){if(!Object.prototype.hasOwnProperty.call(p,k)||DENY.test(k)||n>=12)continue;var v=p[k];
    if(typeof v==='number'&&isFinite(v)){o[k]=Math.round(v*100)/100;n++}
    else if(typeof v==='boolean'){o[k]=v;n++}
    else if(typeof v==='string'&&v.length){o[k]=v.slice(0,40);n++}}
  return o}
function read(){try{return JSON.parse(get(Q,'[]'))||[]}catch(_){return []}}
function write(a){set(Q,JSON.stringify(a.slice(-MAX)))}
/* once: fires only the first time ever on this phone (first_* events), keyed by name */
function track(name,props,opts){try{if(off())return;opts=opts||{};
  if(!/^[a-z][a-z0-9_]{1,47}$/.test(name))return;
  if(opts.once){var ok='dl_once_'+name;if(get(ok,''))return;set(ok,'1')}
  if(opts.session){var sk='__dlS_'+name;if(window[sk])return;window[sk]=1}
  if(opts.key){window.__dlK=window.__dlK||{};if(window.__dlK[opts.key])return;window.__dlK[opts.key]=1}
  try{if(window.__metaFwd)window.__metaFwd(name,clean(props))}catch(_){}
  var a=read();a.push({id:uuid(),anon_id:aid,name:name,props:clean(props),env:env(),platform:platform(),app_version:ver||null,occurred_at:new Date().toISOString()});write(a);
  schedule(name==='app_first_open'||/^purchase_|^subscription_|^checkout_/.test(name)?1500:8000)}catch(_){}}
var timer=0,busy=false;
function schedule(ms){if(timer)return;timer=setTimeout(function(){timer=0;flush()},ms)}
function flush(){if(busy||off())return;var a=read();if(!a.length)return;if(!window.DialedSB)return schedule(5000);
  if(navigator.onLine===false)return schedule(30000);
  busy=true;var batch=a.slice(0,BATCH);
  window.DialedSB().then(function(sb){
    return sb.auth.getUser().then(function(r){var u=r&&r.data&&r.data.user;if(u)batch.forEach(function(e){if(!e.user_id)e.user_id=u.id});return sb.from('events').insert(batch)}).catch(function(){return sb.from('events').insert(batch)});
  }).then(function(res){var err=res&&res.error;
    /* 23505 = already stored (a retry after a lost reply): treat as sent */
    if(!err||err.code==='23505'){var ids={};batch.forEach(function(e){ids[e.id]=1});write(read().filter(function(e){return !ids[e.id]}));busy=false;if(read().length)schedule(1200)}
    else{busy=false;schedule(60000)}
  }).catch(function(){busy=false;schedule(60000)})}
document.addEventListener('visibilitychange',function(){if(document.hidden)flush()});
window.addEventListener('online',function(){schedule(2000)});
setTimeout(flush,6000);
window.dtrack=track;
window.DialedAnalytics={track:track,flush:flush,optOut:function(on){set(OFF,on?'true':'false');if(on)write([])},isOff:off,anonId:function(){return aid},
  markSandbox:function(){set('dl_sandbox','1')},_queue:read};
/* first open, and one app_open per launch / return after 30 min (daily, weekly and monthly actives) */
track('app_first_open',{},{once:true});
var lastOpen=0;function opened(){var n=Date.now();if(n-lastOpen<30*60e3)return;lastOpen=n;track('app_open',{})}
opened();document.addEventListener('visibilitychange',function(){if(!document.hidden)opened()});
/* acquisition: campaign tags on a dialed:// or universal link (utm_source, utm_campaign, ref) */
try{var App=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.App;if(App&&App.addListener)App.addListener('appUrlOpen',function(d){try{var u=new URL(d.url);var s=u.searchParams;
  if(s.get('utm_source')||s.get('utm_campaign')||s.get('ref'))track('campaign_opened',{source:s.get('utm_source')||'',campaign:s.get('utm_campaign')||'',ref:s.get('ref')||''})}catch(_){}})}catch(_){}
})();

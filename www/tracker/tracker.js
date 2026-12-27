/* DIALED activity tracker (native build)
   GPS tracking for Run, Bike and Walk.
   Native: @capacitor-community/background-geolocation keeps recording with the screen locked.
   Web (dev in a browser): falls back to navigator.geolocation so you can try the UI.
   Uses the app's own CSS variables (--red, --org, --fire, --bg, --card, --ink) so it looks like DIALED. */
(() => {
'use strict';

/* ---------- platform + plugins ---------- */
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const PLATFORM = Cap && Cap.getPlatform ? Cap.getPlatform() : 'web';
const PL = n => (Cap && Cap.Plugins && Cap.Plugins[n]) || null;
const BG = () => (NATIVE ? PL('BackgroundGeolocation') : null);
const GEO = () => (NATIVE ? PL('Geolocation') : null);
const PREF = () => (NATIVE ? PL('Preferences') : null);
const FS = () => (NATIVE ? PL('Filesystem') : null);
const SHARE = () => (NATIVE ? PL('Share') : null);
const HAP = () => (NATIVE ? PL('Haptics') : null);
const AWAKE = () => (NATIVE ? PL('KeepAwake') : null);
const APP = () => (NATIVE ? PL('App') : null);
const LN = () => (NATIVE ? PL('LocalNotifications') : null);
const D = () => window.DialedApp || {};

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = t => (D().toast ? D().toast(t) : console.log('[DIALED]', t));
const haptic = async kind => {
  try {
    const h = HAP();
    if (h) { if (kind === 'success') await h.notification({ type: 'SUCCESS' }); else await h.impact({ style: kind === 'light' ? 'LIGHT' : 'HEAVY' }); }
    else if (D().buzz) D().buzz(kind === 'light' ? 10 : [30, 40, 30]);
  } catch (_) {}
};
const sound = k => { try { D().play && D().play(k); } catch (_) {} };
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- storage: Preferences for small data, Filesystem for routes ---------- */
const store = {
  async get(k) { try { if (PREF()) { const r = await PREF().get({ key: k }); return r && r.value ? JSON.parse(r.value) : null; } return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } },
  async set(k, v) { const s = JSON.stringify(v); try { if (PREF()) await PREF().set({ key: k, value: s }); else localStorage.setItem(k, s); } catch (_) {} },
  async del(k) { try { if (PREF()) await PREF().remove({ key: k }); else localStorage.removeItem(k); } catch (_) {} }
};
const files = {
  async write(id, obj) { const data = JSON.stringify(obj); if (FS()) { await FS().writeFile({ path: `dialed/activities/${id}.json`, data, directory: 'DATA', encoding: 'utf8', recursive: true }); return; } localStorage.setItem('dl_act_' + id, data); },
  async read(id) { try { if (FS()) { const r = await FS().readFile({ path: `dialed/activities/${id}.json`, directory: 'DATA', encoding: 'utf8' }); return JSON.parse(r.data); } return JSON.parse(localStorage.getItem('dl_act_' + id) || 'null'); } catch (_) { return null; } },
  async del(id) { try { if (FS()) await FS().deleteFile({ path: `dialed/activities/${id}.json`, directory: 'DATA' }); else localStorage.removeItem('dl_act_' + id); } catch (_) {} }
};
const K = { active: 'dialed.activeActivity', index: 'dialed.activities', settings: 'dialed.trackerSettings' };

/* ---------- activity types + units ---------- */
const TYPES = {
  run: { n: 'Run', verb: 'Run', gpx: 'running', maxSpeed: 12, still: 0.6, pace: true },
  bike: { n: 'Bike', verb: 'Ride', gpx: 'cycling', maxSpeed: 25, still: 1.2, pace: false },
  walk: { n: 'Walk', verb: 'Walk', gpx: 'walking', maxSpeed: 12, still: 0.4, pace: true }
};
const ICON = {
  run: '<svg viewBox="0 0 24 24"><circle cx="14" cy="4.5" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-4h5l3 4M11 15l2-7"/></svg>',
  bike: '<svg viewBox="0 0 24 24"><circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-8h5l3 8M10 8l3 8h-7M14 5h3"/></svg>',
  walk: '<svg viewBox="0 0 24 24"><circle cx="13" cy="4.5" r="2"/><path d="M10 21l2-6 2 2 1 4M8 13l2-5h3l2 4 3 1M12 8l-1 7"/></svg>'
};
let settings = { unit: 'mi', autoPause: true, type: 'run', voice: false, mode: 'quick', goal: null, dash: null, env: 'out' };
const indoorSel = () => settings.env === 'in';
/* ---------- voice cues (spoken split and status updates, like a running coach) ---------- */
const spokenT = ms => { let s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); s %= 60; const P = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return [h ? P(h, 'hour') : '', m ? P(m, 'minute') : '', s || (!h && !m) ? P(s, 'second') : ''].filter(Boolean).join(' '); };
function say(t) {
  return; // voice cues removed
  if (!settings.voice) return;
  try { const S = window.speechSynthesis; if (!S || typeof SpeechSynthesisUtterance === 'undefined') return; S.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.03; u.pitch = 1; S.speak(u); } catch (_) {}
}
const unitWord = n => (settings.unit === 'mi' ? (n === 1 ? 'mile' : 'miles') : (n === 1 ? 'kilometre' : 'kilometres'));
function spokenRate(type, ms, m) {
  if (!m) return '';
  if (TYPES[type].pace) return `${spokenT(ms / (m / UM()))} per ${unitWord(1)}`;
  return `${speedStr(ms, m)} ${settings.unit === 'mi' ? 'miles per hour' : 'kilometres per hour'}`;
}
function splitFlash(n, ms) {
  const host = $('#trk .pm') || (document.getElementById('tkmap') || {}).parentNode; if (!host) return;
  const f = document.createElement('div'); f.className = 'tk-flash';
  f.innerHTML = `<span>${UL() === 'mi' ? 'Mile' : 'Km'} ${n}</span><b>${TYPES[A.type].pace ? fmtT(ms) : speedStr(ms, UM())}</b><small>${TYPES[A.type].pace ? 'split' : rateUnit(A.type)}</small>`;
  host.appendChild(f); setTimeout(() => f.classList.add('out'), 3200); setTimeout(() => f.remove(), 3800);
}
const UM = () => (settings.unit === 'mi' ? 1609.344 : 1000);
const UL = () => (settings.unit === 'mi' ? 'mi' : 'km');

const fmtT = ms => { let s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); s %= 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
const fmtD = m => (m / UM()).toFixed(2);
const paceStr = (ms, m) => { if (!m || m < 15) return '–:––'; const p = ms / 1000 / (m / UM()); if (!isFinite(p) || p > 5999) return '–:––'; let mm = Math.floor(p / 60), ss = Math.round(p % 60); if (ss === 60) { mm++; ss = 0; } return `${mm}:${String(ss).padStart(2, '0')}`; };
const speedStr = (ms, m) => { if (!ms || !m) return '0.0'; return ((m / UM()) / (ms / 3600000)).toFixed(1); };
const rateStr = (type, ms, m) => (TYPES[type].pace ? paceStr(ms, m) : speedStr(ms, m));
const rateUnit = type => (TYPES[type].pace ? `/${UL()}` : (settings.unit === 'mi' ? 'mph' : 'km/h'));
const rateLbl = type => (TYPES[type].pace ? 'pace' : 'speed');
const elevStr = m => (settings.unit === 'mi' ? `${Math.round(m * 3.281)} ft` : `${Math.round(m)} m`);
const nameFor = (type, ts, indoor) => { const h = new Date(ts).getHours(); const t = h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night'; return `${indoor ? 'Indoor' : t} ${TYPES[type].verb}`; };

/* ---------- geo maths ---------- */
const hav = (a, b) => { const R = 6371008.8, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); };
/* black & white look: the run screens are always dark, so accents are white */
const accentColor = v => { if (document.documentElement.classList.contains('mono')) return '#ffffff'; const t = document.createElement('i'); t.style.color = `var(${v})`; document.body.appendChild(t); const c = getComputedStyle(t).color; t.remove(); return c && c !== 'rgba(0, 0, 0, 0)' ? c : '#7c3aed'; };

/* ---------- accent: DIALED green by default, or the app colour / skin the person picked ---------- */
let ACC = { kind: 'default', a: '#22C55E', hi: '#4ADE80', lo: '#16A34A', ink: '#04150A' };
function applyAccent() {
  try { const x = D().accent ? D().accent() : null; if (x && x.a) ACC = x; } catch (_) {}
  /* the default DIALED look is black and white: no skin and no colour picked means white metal, not green */
  try { if ((!ACC.kind || ACC.kind === 'default') && document.documentElement.classList.contains('mono')) ACC = { kind: 'default', a: '#FFFFFF', hi: '#FFFFFF', lo: '#B9BDC6', ink: '#0B0C0E', stops: ['#FFFFFF', '#F1F2F4', '#D9DCE1', '#C3C7CE'] }; } catch (_) {}
  const r = document.documentElement.style;
  const btn = ACC.stops && ACC.stops.length > 2 ? `linear-gradient(180deg,${ACC.stops.map((c, i) => `${c} ${Math.round(i / (ACC.stops.length - 1) * 100)}%`).join(',')})` : `linear-gradient(180deg,${ACC.hi} 0%,${ACC.a} 50%,${ACC.lo} 100%)`;
  const put = (k, v) => { if (r.getPropertyValue(k) !== v) r.setProperty(k, v); };
  put('--rx-g', ACC.a); put('--rx-g2', ACC.hi); put('--rx-gd', ACC.lo); put('--rx-gink', ACC.ink); put('--rx-gbtn', btn);
  routeCol = { s: ACC.lo, m: ACC.a, f: ACC.hi };
}
/* ---------- state ---------- */
let A = null;           // active activity (persisted every few seconds)
let ui = null;          // current screen: 'perm' | 'setup' | 'rec' | 'summary' | 'history' | 'detail'
let gpsFix = null;      // latest raw fix {lat, lon, acc, alt, t}
let watcherId = null, previewWatch = null, tickIv = 0, saveIv = 0, notifIv = 0, lastNotif = 0;
let map = null, routeLine = null, routeGlow = null, meMarker = null, startMarker = null, follow = true;
let rawBuf = [];        // reset marker (kept for compatibility)
let KF = null;          // Kalman filter state

/* ---------- Kalman filter: constant-velocity model in local metres, one filter per axis.
   Measurement noise comes from each fix's reported accuracy, so good fixes pull hard and weak ones barely move the track.
   Tuned on simulated runs, walks and rides with realistic GPS drift: about half the distance error of simple averaging. */
const KF_Q = { run: 0.3, bike: 0.5, walk: 0.2 };
function kfStep(f, type) {
  if (!KF) { const a2 = Math.max(9, f.acc * f.acc); KF = { o: [f.lat, f.lon], mL: 111320 * Math.cos(f.lat * Math.PI / 180), x: [0, 0, 0, 0], Px: [a2, 0, 9], Py: [a2, 0, 9], t: f.t }; return [f.lat, f.lon, 0]; }
  const dt = Math.max(0.2, Math.min(10, (f.t - KF.t) / 1000)); KF.t = f.t;
  const qq = (KF_Q[type] || 0.3) ** 2, R = Math.max(9, f.acc * f.acc);
  const upd = (P, pi, vi, z) => {
    let p = KF.x[pi], v = KF.x[vi]; p += v * dt;
    let a = P[0], b = P[1], d = P[2];
    a = a + 2 * dt * b + dt * dt * d + qq * dt ** 4 / 4; b = b + dt * d + qq * dt ** 3 / 2; d = d + qq * dt * dt;
    const S = a + R, k1 = a / S, k2 = b / S, y = z - p;
    KF.x[pi] = p + k1 * y; KF.x[vi] = v + k2 * y;
    P[0] = (1 - k1) * a; P[1] = (1 - k1) * b; P[2] = d - k2 * b;
  };
  upd(KF.Px, 0, 2, (f.lon - KF.o[1]) * KF.mL);
  upd(KF.Py, 1, 3, (f.lat - KF.o[0]) * 111320);
  return [KF.o[0] + KF.x[1] / 111320, KF.o[1] + KF.x[0] / KF.mL, Math.hypot(KF.x[2], KF.x[3])];
}

/* moving time = time spent in 'rec' state */
const nowMs = () => Date.now();
const movingMs = () => (A ? A.movingMs + (A.state === 'rec' && A.segStart ? nowMs() - A.segStart : 0) : 0);
const elapsedMs = () => (A ? nowMs() - A.startedAt : 0);

/* ---------- GPS processing ---------- */
const sigLevel = acc => (acc == null ? 0 : acc <= 6 ? 4 : acc <= 12 ? 3 : acc <= 20 ? 2 : acc <= 25 ? 1 : 0);
const sigText = l => ['Searching for GPS…', 'Weak GPS', 'Fair GPS', 'Good GPS', 'Strong GPS'][l];

function onFix(f) {
  if (!f || !isFinite(f.lat) || !isFinite(f.lon)) return;
  gpsFix = f;
  try { window.DialedLiveSync && setTimeout(window.DialedLiveSync, 0); } catch (_) {}
  updateSignal();
  if (!A || A.state === 'pause' || A.indoor) { if (ui === 'setup' && map) centerOn([f.lat, f.lon]); return; }
  /* GPS warm-up: the first point of a recording must be a good fix (≤15 m) for the first 30 s, so the track doesn't start with a jump */
  if (f.acc > (A.pts.length === 0 && f.t - A.startedAt < 30000 ? 15 : 25)) return;
  const last = A.lastRaw;
  if (last && f.t <= last.t) return;                        // duplicate / out of order (e.g. overlapping watchers)
  if (last) {
    const d = hav([last.lat, last.lon], [f.lat, f.lon]), dt = (f.t - last.t) / 1000;
    if (dt > 0 && d / dt > TYPES[A.type].maxSpeed) {        // impossible jump
      /* If several fixes in a row agree with each other but not with the last point, the last point was the outlier: re-anchor there. */
      const r = A.rej;
      if (r && hav([r.lat, r.lon], [f.lat, f.lon]) / Math.max(0.5, (f.t - r.t) / 1000) <= TYPES[A.type].maxSpeed) A.rej = { lat: f.lat, lon: f.lon, t: f.t, n: r.n + 1 };
      else A.rej = { lat: f.lat, lon: f.lon, t: f.t, n: 1 };
      if (A.rej.n < 4) return;
      A.rej = null; rawBuf = []; KF = null;
      if (A.pts.length <= 1) A.pts = []; else A.newSeg = true;
    } else A.rej = null;
  }
  A.lastRaw = { lat: f.lat, lon: f.lon, t: f.t };

  /* Kalman-filtered position */
  if (!rawBuf.length) KF = null; rawBuf = [1];
  const kf = kfStep(f, A.type);
  const sp = [+kf[0].toFixed(6), +kf[1].toFixed(6), f.t, f.alt != null && isFinite(f.alt) ? Math.round(f.alt * 10) / 10 : null];

  const prev = A.pts[A.pts.length - 1];
  if (prev && !A.newSeg) {
    const d = hav(prev, sp);
    /* only count a step once you've clearly moved: at least 2.5 m, or half the fix's accuracy (stops GPS jitter adding distance while you stand still) */
    if (d < Math.max(2.5, 0.5 * f.acc) || (kf[2] < TYPES[A.type].still * 0.5 && d < 5)) { return; }
    const dt = Math.max(0.5, (sp[2] - prev[2]) / 1000);
    if (A.state === 'auto' && d / dt > TYPES[A.type].still) resumeFromAuto();
    if (A.state !== 'rec') return;
    A.dist += d;
    A.lastMove = nowMs();
    elevation(sp[3]);
    splitsCheck();
  } else {
    A.lastMove = nowMs();
    if (A.newSeg) { A.brk.push(A.pts.length); A.newSeg = false; }
  }
  A.pts.push(sp);
  drawRoute(true);
}

function elevation(alt) {
  if (alt == null) return;
  /* GPS altitude is noisy (±5–10 m): use the median of the last 9 readings and only count climbs of 3 m or more (hysteresis), so noise doesn't pile up as fake elevation gain */
  A.altBuf.push(alt); if (A.altBuf.length > 9) A.altBuf.shift();
  const med = [...A.altBuf].sort((a, b) => a - b)[Math.floor(A.altBuf.length / 2)];
  if (A.altRef == null) A.altRef = med;
  if (med - A.altRef >= 3) { A.gain += med - A.altRef; A.altRef = med; } else if (A.altRef - med >= 3) A.altRef = med;
}

function splitsCheck() {
  const U = UM();
  while (A.dist >= (A.splits.length + 1) * U) {
    const m = movingMs(), prev = A.splits.reduce((a, s) => a + s.ms, 0);
    const alt = A.pts.length ? A.pts[A.pts.length - 1][3] : null;
    const lp = A.pts.length ? A.pts[A.pts.length - 1] : null;
    A.splits.push({ ms: m - prev, alt, unit: settings.unit, ll: lp ? [lp[0], lp[1]] : null }); A.splitAt = nowMs();
    sound('up'); haptic('medium');
    const n = A.splits.length;
    splitFlash(n, m - prev);
    say(`${n} ${unitWord(n)}. Time ${spokenT(m)}. ${TYPES[A.type].pace ? 'Split pace' : 'Split speed'} ${spokenRate(A.type, m - prev, UM())}.${goalSpeech()}`);
  }
}

/* ---------- auto-pause ---------- */
function autoPauseCheck() {
  if (!A || A.indoor || A.state !== 'rec' || !settings.autoPause) return;
  if (A.lastMove && nowMs() - A.lastMove > 10000) {
    A.movingMs += A.lastMove - A.segStart; A.segStart = null; A.state = 'auto';
    haptic('light'); render();
  }
}
function resumeFromAuto() { A.state = 'rec'; A.segStart = nowMs(); A.lastMove = nowMs(); haptic('light'); render(); }

/* ---------- demo GPS: only in a browser that blocks location (e.g. the claude.ai preview). Never used in the native app. ---------- */
let demo = false, demoIv = 0, demoPos = [43.6426, -79.3871], demoHead = 0.6, demoN = 0;
const DEMO_SPEED = { run: 3.2, bike: 7, walk: 1.4 };
const demoFix = () => onFix({ lat: demoPos[0], lon: demoPos[1], acc: 4, alt: 90 + 6 * Math.sin(demoN / 60), t: Date.now() });
function demoStep() {
  if (A && A.state !== 'pause') {
    demoN++; demoHead += 0.045 + 0.03 * Math.sin(demoN / 25);
    const v = DEMO_SPEED[A.type] * (0.92 + 0.16 * Math.random()), m = 111320;
    demoPos = [demoPos[0] + Math.cos(demoHead) * v / m, demoPos[1] + Math.sin(demoHead) * v / (m * Math.cos(demoPos[0] * Math.PI / 180))];
  }
  demoFix();
}
function enableDemo() {
  if (NATIVE || demo) return; demo = true;
  toast('Location is blocked in this preview, so you’ll see a demo route');
  if (watcherId != null || previewWatch != null) { clearInterval(demoIv); demoIv = setInterval(demoStep, 1000); }
  demoFix(); updateSignal();
}

/* ---------- GPS watchers (battery: only while the tracker needs them) ---------- */
async function startPreview() {
  if (previewWatch != null || watcherId != null) return;
  try {
    if (GEO()) { previewWatch = await GEO().watchPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }, (p, err) => { if (p && p.coords) onFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, alt: p.coords.altitude, t: p.timestamp || Date.now() }); }); }
    else if (demo) { previewWatch = 'demo'; clearInterval(demoIv); demoIv = setInterval(demoFix, 1000); demoFix(); }
    else if (navigator.geolocation) {
      previewWatch = navigator.geolocation.watchPosition(p => onFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, alt: p.coords.altitude, t: p.timestamp }), e => { if (e && e.code === 1) enableDemo(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
      setTimeout(() => { if (!gpsFix && previewWatch != null) enableDemo(); }, 7000);
    } else { previewWatch = 'demo'; enableDemo(); }
  } catch (_) { if (!NATIVE) { previewWatch = 'demo'; enableDemo(); } }
}
async function stopPreview() {
  if (previewWatch == null) return;
  clearInterval(demoIv); demoIv = 0;
  try { if (GEO()) await GEO().clearWatch({ id: previewWatch }); else if (previewWatch !== 'demo') navigator.geolocation.clearWatch(previewWatch); } catch (_) {}
  previewWatch = null;
}
const notifText = () => (A ? `${TYPES[A.type].n} in progress – ${fmtD(A.dist)} ${UL()} – ${fmtT(movingMs())}` : 'DIALED');
async function addBgWatcher() {
  return BG().addWatcher({
    backgroundTitle: 'DIALED', backgroundMessage: notifText(),
    requestPermissions: false, stale: false, distanceFilter: 3
  }, (loc, err) => {
    if (err) { if (err.code === 'NOT_AUTHORIZED') showPermDenied(); return; }
    if (loc) onFix({ lat: loc.latitude, lon: loc.longitude, acc: loc.accuracy, alt: loc.altitude, t: loc.time || Date.now() });
  });
}
async function startTracking() {
  await stopPreview();
  if (watcherId != null) return;
  try {
    if (BG()) {
      watcherId = await addBgWatcher();
      /* Android: refresh the foreground-service notification text ("Run in progress – 2.4 mi – 18:32").
         The plugin sets the text when a watcher starts, so we start a fresh watcher, then remove the old one (no gap; duplicates are dropped in onFix). */
      if (PLATFORM === 'android') { clearInterval(notifIv); notifIv = setInterval(async () => { if (!A || A.state === 'pause') return; try { const old = watcherId; watcherId = await addBgWatcher(); await BG().removeWatcher({ id: old }); } catch (_) {} }, 30000); }
    } else if (demo || !navigator.geolocation) {
      watcherId = 'demo'; demo = true; clearInterval(demoIv); demoIv = setInterval(demoStep, 1000);
    } else if (navigator.geolocation) {
      setTimeout(() => { if (A && A.pts.length === 0 && watcherId != null && !demo) enableDemo(); }, 7000);
      watcherId = 'web:' + navigator.geolocation.watchPosition(p => onFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, alt: p.coords.altitude, t: p.timestamp }), () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    }
  } catch (e) { toast('GPS could not start'); }
}
async function stopTracking() {
  clearInterval(notifIv); notifIv = 0;
  if (watcherId == null) return;
  clearInterval(demoIv); demoIv = 0;
  try { if (watcherId === 'demo') {} else if (String(watcherId).startsWith('web:')) navigator.geolocation.clearWatch(+String(watcherId).slice(4)); else await BG().removeWatcher({ id: watcherId }); } catch (_) {}
  watcherId = null;
}

/* ---------- permissions: explain first, then ask; help if denied ---------- */
async function locationState() {
  try { if (GEO()) { const r = await GEO().checkPermissions(); return r.location; } } catch (_) {}
  try { if (navigator.permissions) { const r = await navigator.permissions.query({ name: 'geolocation' }); return r.state === 'granted' ? 'granted' : r.state === 'denied' ? 'denied' : 'prompt'; } } catch (_) {}
  return 'prompt';
}
async function notifState() { try { if (PLATFORM === 'android' && LN()) { const r = await LN().checkPermissions(); return r.display; } } catch (_) {} return 'granted'; }

async function ensurePermissions() {
  const loc = await locationState();
  if (loc === 'denied') { if (!NATIVE) { demo = true; return true; } showPermDenied(); return false; }
  if (loc !== 'granted') { const ok = await explain('location'); if (!ok) return false; }
  if (PLATFORM === 'android') { const n = await notifState(); if (n !== 'granted' && n !== 'denied') { await explain('notif'); } }
  if (NATIVE && !(await store.get('dialed.bgExplained'))) { await explain('background'); await store.set('dialed.bgExplained', true); }
  return true;
}
function explain(kind) {
  return new Promise(resolve => {
    const copy = {
      location: { t: 'Map your route', b: 'DIALED uses your location to draw your route and measure distance, pace and splits. Your location stays on your phone.', cta: 'Allow location' },
      notif: { t: 'Live stats on your lock screen', b: 'Android shows a small notification while you record, like “Run in progress – 2.4 mi – 18:32”, so tracking keeps going when your screen is off.', cta: 'Allow notifications' },
      background: { t: 'Keep tracking when your screen locks', b: PLATFORM === 'ios' ? 'Lock your phone and keep moving. DIALED keeps recording and you’ll see a location indicator at the top of the screen. If iOS later asks, choose “Change to Always Allow”.' : 'DIALED records with a notification showing, so your run keeps going with the screen off. For the best results, allow DIALED to run without battery restrictions.', cta: 'Got it' }
    }[kind];
    ui = 'perm';
    shell(`<div class="tk-perm"><div class="tk-perm-ic">${kind === 'notif' ? '<svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 0 1 12 0c0 6 3 7 3 7H3s3-1 3-7M10 20a2 2 0 0 0 4 0"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>'}</div>
      <h2>${copy.t}</h2><p>${copy.b}</p><button class="tk-btn p" data-go>${copy.cta}</button><button class="tk-link" data-no>Not now</button></div>`);
    const el = $('#trk');
    el.querySelector('[data-go]').onclick = async () => {
      try {
        if (kind === 'location') {
          if (GEO()) { const r = await GEO().requestPermissions({ permissions: ['location'] }); if (r.location !== 'granted') { showPermDenied(); return resolve(false); } }
          else if (navigator.geolocation) { await new Promise(res => navigator.geolocation.getCurrentPosition(() => res(), () => res(), { timeout: 8000 })); }
        }
        if (kind === 'notif' && LN()) await LN().requestPermissions();
      } catch (_) {}
      resolve(true);
    };
    el.querySelector('[data-no]').onclick = () => { if (kind === 'location') { closeAll(); resolve(false); } else resolve(true); };
  });
}
function showPermDenied() {
  ui = 'perm';
  const steps = PLATFORM === 'ios'
    ? ['Open Settings', 'Tap <b>Location</b>', 'Choose <b>While Using the App</b> or <b>Always</b>', 'Turn on <b>Precise Location</b>']
    : ['Open Settings', 'Tap <b>Permissions → Location</b>', 'Choose <b>Allow only while using the app</b> or <b>Allow all the time</b>', 'Turn on <b>Use precise location</b>'];
  shell(`<div class="tk-perm"><div class="tk-perm-ic off"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.3-7-11.5a7 7 0 0 1 14 0C19 14.7 12 21 12 21z"/><path d="M4 4l16 16"/></svg></div>
    <h2>Location is off for DIALED</h2><p>DIALED can’t map your ${TYPES[settings.type].n.toLowerCase()} without it.</p>
    <ol class="tk-steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    ${NATIVE ? '<button class="tk-btn p" data-set>Open Settings</button>' : '<p class="tk-small">In a browser, allow location for this site in your browser settings.</p>'}
    <button class="tk-link" data-close>Close</button></div>`);
  const el = $('#trk');
  const s = el.querySelector('[data-set]'); if (s) s.onclick = async () => { try { await BG().openSettings(); } catch (_) {} };
  el.querySelector('[data-close]').onclick = closeAll;
}

/* ---------- map (Leaflet + OpenStreetMap) ---------- */
/* Where map images are blocked (the claude.ai preview), draw a world map from country outlines built into the app (no network needed).
   Outlines: Natural Earth data (public domain), via Apache ECharts' world map, simplified to ~0.1°. */
const WORLD_A = '!#$%&()*+-./0123456789:<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~';
const WORLD = 'w9o%7!b#8-+3=.6=9.!6+4#4.[#)2..%(@+!-##5]#Z$JLT#DFJ-1-4!q#8?6&20?!e#e#,|%o0|#!A.A:.2!)%)$2.2$.22E28I0$!(8*?&&(0!+($B)-)(%*D!#(3#!-&%@-*-9%#%-!D5!5,z(o0}#!##$!!Fh#!!V#/%/-&Bv#!!-$:.20=%#$$86.E4+0:,w-Y77(#)*)!))!<0)&(++!-+&.(!$&)$*&#.2)0#0*!%2(#%$###2(+&&#%%&%(*0/-*#-3#,yFw4-%H#7/+5/1$-<!+13((/$-*(1&/($%%#1$--#5N-D!F.88#.5$!2%6)+*&!++&%&++&28*+$+$!+A.)44&&)K*+(4++%&.2!!)..0#!*)!%3)*G4)#!%8&&%-!$%,Q+p%G$&6+$2$!*=!!P+-!9E$&$!NL!!b#&/=7Z#*F&/+~#!3+B%$A&)0O+00.&A3K+)!)/A-66&g#!)()903,q(T$)&)%/-!/(#%4.+,W-a7+(!5.1(-*#$%%#52&!%)):($!)++$#)!,m>q/$1((#)%#!1&#-%*>V#)7=!&.(.&C!MK&*,ZD|=$Q#+*%!#%)!61:-8%(%7#P$,t@t.i#@&*/3*7Q#(&).#8:$22#&/#37-5/!%%!LP!-(3!9%##/$-##&*:1#/0(!/3<1(_#/<&!*&%(3&-%%<(>.%%$<0(0)&/*%-+-%2(7/!1(*!(/!1(13$(2/4#)%#(*%+#F9(5-%*)!#(#0%/(*-&!&--#.#01D+J!-.$45!(0#062$)&$#.&++)!+&$%.)&#++)()-&4!$&/&$.%0$$(&!2+)%?&)!4&!$2.)(4!8$)2+%6.6&$$6($$)*4$$(+$.&$$0+&%6)6..+2.&(.&)%4&)%+))6++8%&88+(=#)/+4:!8<2-,W9q5*!(0(!<./$#+$&(+E&&%#!.(%#$%.(#%(!6*!1,gD_:+$!#%#$#4&)#%%/!+##%5&*%!0&+&*,{h#j6?*K)$>#&(/!/%$$&%$#%%&#*%!#*5$!$&$(!*+(2)(!$(&*4#2)#,ke#Z4.%1%5&4))#,cb#X(2&&%---)#+&%,Uh#f(#()(+F&%.)41$B.-&1#1)($*8*)*:-$%%#47&3)%$++*&&$98/AJ#<.B/J#3*71--1-@/3(F*(D#731!)##(70$)-((&+&%&-%)#</7+9!7./2#414)!!&9%)0*4*53#$)+!$2+0!+$$%./73*-1$(*$-)+!(0*2-$%.$&-)5&/!9.J%J/@!F115>#3&B%**J19$B2!4+#)+!C/:%C18%43:$!$$&-&$(6&%!(&$$(&!!+3C+8#4)2$/02M:2!G2.!A+4:.+%0&+2209!.&#$&*+$)=%*$&+###&!))&+#(&&&+#%++&!&$%)!$..%).0(21#/...#$($))%!&&$*++4.)#)++!&)%+.$%8!)&!./$(&&$c#76+%*)!$%&!$+.%*7/#$/-7[#H4%&*4*.$)&.6)A#?$6)&%)))&=+&)9)%,s*U:$51!)%(#$*-(9#*%L)(+7#(%/&%#-&#&!&&$.(&)0%=)4%%0.&&))!!&6%++K*,}8q5/$128%)/,U:Q7676-3#%5--!*(!/.)$%&&&()B3!25+)!$&-)#&&$-)$!%&)$=(&&-+&&6/.#40,{1T#%-+#!(57-#%?%+$$0%&.2#,m$U<0(//$*(!/)#+1%$&-$/.(!()6).%:)4(#*,o#a(#()33B%##X#9%&$(2$O%)#0-+$0.+0!+.!)+&41,&u)!*&-4/%!!*0*.$$%#%)**-/!-**!3&((P$!D*.@%52&A6.#+)$#)$&6!$+&#+0.!$)=.8#,eM{/$&)*&!&&$5Q##.((!*1*#%*&/!$&%)2)!+T#($##$-%+%=*./(%+#0!%($)%%-&**/#$$)(#$+*1#.#/(&%?%$#+$01).0+$3.)0!&.*,Q1y7#(*!%1*%.-3$/#-(!(%#/#3+D($+10&$!+.+/0).)%#(Y##E.C-,o+e8)!%-.**!)*-#!%#!-(!*3)(.DA$+.%0)I%)%,u0i>?%$%2$2%#(&%%(83!%+!.-/%1$#%)%&13#(%#*%#%&5#%&*%3&%#/)>$@!3*$.-)2.*:4!=+)#($+06+(!$+8$.),dM[*(!$O)!)+&$&(%D/1,f?X-!+5.Z#(-7*D#&9!*3(0<$*)771!(C*+$)%$#+&$#)&)-+#6-646*&%.&+%+.0%.$4)+5C6#O==&!B&-41?()(2%)(2!0(&>(!+*!3K!#50()1/B&((%,j:%=#*9*!!%($((1!(0&$%&&0+&0#,V@Q$$-((#5)76-)$&))#6.:##+$&)#2&6-))6%AO)%.L&(.#$-57-(1>1%4!82&5)%:)(7+4.+&#&$#+)+2#!&K3&(&&+%&*(%$#)&!%(3.2$!#(4+K-C!C3?<I*0F!7-</--33/%(!$/>**(+%%%3&R#(>!--/#><D!31((/7#%)!(@#!%5--!5*93%*%$##%!)%(%!-$5%@53<J93#)4)2:!$*#(+$*#*1/#3/51/#!!.+.10@4*+*%!)32*%*$GI&!!&608.$4%01$+E*&3%%?%+/&*%<&&:*4)&%)0C(2/)$6J!!4*+)!%?/)1!()1&()>)32%.!C<%N<-$@!$E3/5!%.3$&+7A))#+2+#+)8:08)4#0e#%2-+!26$#+/!$0E!!))(.+)*!-&!0*0&&(++6+&+0)!&/$%:/24*2!+(&+G.++#).$&%#/+#,oNo0!%.(#*F!-%3&()46.&)#$#6!)%!#,i/T+6F8/$*+!!/)-8%!%+%<-95(/5-*7<!<+%%(/517!$6*4*)!^#8!!q#Q#)+-0.:&,e.}&29#70#&*0%)($*:3$-0*)/J&*(3!5(-!-/H+*)1)53!39&5%*<#076-C!0%$)).6)).!.+)(4+8!.2#&?&A=$)2++#,t@y8&$%(+$&&%!+)+#$(5(1$!..0.&#1/*,~AW9I#-%!%-$!&%#*!3++.#()(,|Fg8:++0:0E+88?0M0A!0((#)##(7*/&3%6#&%0$)#//.!#(+/0!%%+#6(4)0($%%!.#X#/!%*$(!!(<3%$*&#)).%#G4)(!&2&B!0+($%(9*%$$$*(7$!+*$!A*&1#()33(3//*!%(f#!,TAa:<$B2E%:*!%,v_#Q<G(234(23/!<+)+#%/#(&&$*!$&/!!&+$7&#&1!!)+!!&/#%&+&2(,Z>e<-%&(57#*0.!%2$/*&$%%4#$$%*6+$%4!!%/(.#*(:&#%3*)!(%&%4.(/+)$(*3-#!./%+.*.(-!$*#*--!#$:2/!%%-!&$!&5%B$3#%$!)8.5$+$$#).+#!&%&+$#&6?80.#,_c#m=.#(()!$)+$(3(#*$)!*&()$+)#,VIcA&%!%-*-&!)+)+!,]JoA!(7-1!%).+A$,lKqB+&W#5)*%%:$.(1(@&#&3&>33%*0@#))0&#.)6.++%!%)%,dGSD0##1F%*+206!,]Q#oD:(.*.#9(_#+%$!$8&!).#%)+$+(,|Fg81%@<L!*#)/(%l#7*)!)0)+8-G7.$&-$#+/!%+l#A9(B&*#7&*)5#5&(0($!*p0!#))$*#$+((-&!$&#&$(!$+-(-&(+&.%**!!$##-!($.$/!$$#)/%/))+2$/!*%%&$.+&2(-+&)##1*(-(+.)*#&.(##)1+)&!#8(3)#$)&-#/-1+)++$-!(&4:%$%-#8F.FK@4%)($5#(*3(%)D6$&5#7$!^&I%K-M(/))!($4+0!$&.%(%m#48$$%f#3/*)#%$2!#)6)2$$(6.=)(%)!=.-$&&4(634#)!%&0+%!+&&*)#%(4!.+6![$5I!A-9((%)#Y##U#).(0!$()&0(!%-!=1*)!).#36&&A&0+H(##7$+)O).#)*6(8!=*k#!.$%):-))7!-.?$+%0!((2&*1)%+!##+!!%7$0-%)0!$+*+&)4$?.-+%%-!.)%&2$#%&)3!F)/+))+!!&/$$+)&.#&&-$=+8(4*#*A11!%#.#5(8%2$%#8!3%2*#*+%68:*+/-!!(634)8=2$%!&)-$#0a##&#*#0(4!/(0!$%>(+(&$!(2*%*J1@0(#6%)-1!7+9#!#2(B3-!F0F!C#6-M#971%<$$#(!!(/#_#.$%A%(#2$4()(1(7!.%1#%%)#1&)%1()#/(/5(#!<%%2*!*&+6!4@**K+M*A5K-+%%%)&=!C%&(%/)*%32/%%)!6-&(-(4&4-*++++*&)()0.1A$)12K0=6$2(4*)>222$)+#%$&)($$!%)&$($&&/!24-&#.2)E(!#.$2%6+8*#(0!&#%#0!(%.%:#)%.$$%**$(7#8#!/+!%*($*%C$)%&%%(/(0&++$%%%))$*$&=0+*!+0)($)$#&.#*$!)+!%$++)!$#*%.$$*$$)(##.%/#4!#%+%/*6&1-4&.(!(-#0##%2%#(9$4(%#.!(%)!!%:%$(**4&+#**.+.*4$0(</H()%%%E24$*!$$4!)**%&#4)2/!/-#0!(#)(>/B%@7H%7&r##*%-15#@7>):(#->5/#9---3%)%1(,RY#QF6$)&.$C(/(&#C+-)2!=*05+#.)5=&&C#:*8<#-6-.#$&M/!*<$*#!#5!.##(:)$-7%P$$&>$*&1*N(n#%-)#+]#&12Y#&c#!P+r##1)!$c#.X##($.&>$$&2)($+&m#4+#$%*-,xT#WFD0)&?$2%!(1*,VIiFS#%81n#!*+/$!+?!,bL^E8&4%$0<+0&8%-)&$1!()))8%<):+W#&.#:35-0&(/8)%$)$4#!(+#(&&)=%7)2&O#0*3-8+2#7(.!(-.+2&**.&.(#&+&G*(%9(K)#(9*0$#*+.:&A%$#F-?&%%)#0+2(&(3$>(O!.%!#F!/#=!#(@$Y#*(%$%2&%-.)!%+$$(!&.$#%+!2%#(1$G%1*E&2(##/!.%7!$%.%/!&%(%3)$%(!+##*%(1)!&((328.@($&*#5.(!$(1&2-%#>).#!%)#!%)!.%%#0-$&+()&0(%#+#-#+(.!##+%(--0$-+*-!$(9.%#()!%<0&(<)4-O7#(T#+9.<$($&$*!1)0&5$$&(#70&&/!%%/+%!&(7!<(9)#+2)$)C()*$&*)Q#&32Q#:9:-!!)-%/)&&J(!)8&5))&5#&&1!%+-!3+(%.%!%]#$4*1&1#3&Z#!-$#+@(7)10U##Z#.#6=88)G&:%9*1/.3=-D*,fR#mF4%M$&#/%)#9-4$.*.$&#*(&-7%/$#&$-7!@49$7..)6*=&*)2!F).$.%-+8!!$,bOsF^#*F7N!+#&(**7!/6!46!*&$$I&,d[#qF.$$%0&8!M/$%n#1-*1#*19#@(50H)MI5.g#&K(##,hOUG#(5#N+0+:&8%+*,fS#kG&#/#1!)$7!&$/&G$.(,dQ#uG%1.#$(/!&(($#%N!(&+!/&C)n##2):#*!-)+$/$2$C-%&0!5$+$3&8$6#&&8%,ZV#mG0#(%4$)%&):#$(/-9%D&p#1<$/&Y#)0)X#%%&+$-!%%($!%<#J&))Q#&N#Q#)F$.&A!7$4&4!+(:!E1Q#!!&7&+&3)=+0#&/,xO}G:#(*Q#)4%5!O%N#O*(%2#)&Y#(!$O)G!K%4(5(8#5!!(D#3!3+!(5#v#!#)9%7!(&/#50&.50P#1&)$<$.$*&8$C%,jY#YH1(.%-!+%9%%%3$$+5((*-&$(*#-#*+*%>!#&(#s#=S#!%&.!6#,jT#SH/$3.C*#%,dPcHQ##%%V#!%&2$,ZW#iH6!>(2!!(P#3$!+[#&,zV#uH)*p#!S#+:!,rPqH?#*%+#N(1)4$9$(.O(,~S#SI4*6&0(C%+19#3+D&N!#&?#*$0$3$!&1%&&3!!&O$,tNyI?-A#)(2#()4!%(6%((8!)#+$0(L(/(*)!-1$#*<+.*3$(%H&*&6!@$(&+!5$^#.r##/&?&>!5&%&Q##)&9#7&6$*)M#D&.&G$5&S#%,lDsJe##N%m#&A#+(I#%%Z%5u#&X$99$+(H#C!3(b#$6#$(l#!?(:!#%v#$y#(*(B!=%1(N##*/%J!9&+%3!)#S#!.(2$)%]#/%)B&)%F!(&#(3#@)%%3&!%5!#+!*5$#):)E$5&(+=$O-8!8+9(B$%)?)1!$)3*/!)&F#40I$G#C&X#!4$]#2#.^##M-=#+$5!L0u$0H$I+x#1J#2&P(P&i#+V##P(<&[#$E)V$((&2$-!O&]##0&H$m#+e##D&G&S#($$c#(_#.2$*$=!#&S##B&Y#!E*+$B+[#!G(1&0&K%%&E#,a&i9#(2#)$!*(!!*3)(1/0**5#()!&3%$+66C$$&6(!%,pD|==##%)#)(5$!)(!%#&%%$/)$&&!,VF_=2(1($&*##)-&6!,XD|<#PH$@):&.%/+!&+)$*%!$#=-)&7)%&4.5!#))&($.!.)&%0!,xF_:#5%!#)&)*-*$&)%$+$#&)++#!(,hFX8(%)/(#/2.&$))(,jFp7/$+A.#$(#((#+(**,jCb.&%*75*((&*%(&3%()--%*1--(5&5*%#/%##-)*##+3#()##5%#-5&51*#(!7)3-(#1%!!3%(&>*(!1)%##&/#-0%#%3!.%)(*($*(%&-%#!**(%*$-%##(51$/)/6!#3.-K!E*3&D/%7(#5)%&.&$($)+&$&9(%*/)++=&<$*/-).)5#(..#8)&(#%&$#+$$(&*$0(5%1))$!)5&(++!$)4-$+((%)&!/))&)!(&!&.!(&&+(-%$$4)$-!#.=#(+-(-)0$*&)&#+1$!&-%$%(&4.%)6$&+&!%1*#+!)+#3&2#+4!-)!&2+!&/&)0#)))!)&&%&+##+($.+%%-&%(*!*2):)&&0(2%=$$+!0E+.&6).!0&+%O+8%20?)?&[#%)).&A(e#.$!.+&+/$5.*%($(%#$*&##(+*)B2!,eW#U-$(5>/%3)!400?$$$&#,ab#a7/.%/*!**5!)*%%@)139*31*$5(D5#&0&$)-!!$88-./#119**/1#*$(/&(:(&(#*)%.$...$4(:#*/*&9*$%%!#(*$$%51%-:-0>!(+(0/%#<+-%2$81&*9-/%)$$%2&4*/*+$!-*$&%%*$(-!*(#/-1-$)-*%*!&%)$!/*!$%(!#((#$%5#)(1/-!*17%($(%%&#(/!-0%%&1*#!$#(*#%&#(*$(%/#*(%$%*)*%%*$%.&0(&-(-.#((!3!1+#.&)7$-+/-/!%(()#%%&(*-+***$%%&-!/-!#0-(-!%.1$)6/&%2$&<%$)#0&.60!6!4*!%0-)((!%((>+/*7#-((->$!0*$!)(&(#9)*%/3#2%$7(7)%%(&#%(+/!$)*!/)#)-!D:/!%(H:()*#!2(.)$&%)$#2%&%0&+/&(65$-)*#(&#0@.2)%&#6-&-#%0!&)&$+4)!&4$$(0$00=$0.C+!2)&#$+&*6$0/&I+4%$)(&2EI*2)&&%0&.4$).8&$%%#+%##8/.!4(27!1(-&(Y#(=-2##(:>a$%2(C*4$!%.#I2Y#&8)0.6+!$-0.2G*82:$.&+02$$&A&:#%.<41!*(/&5%*+)$!+6==(A0!&#$6=0.!./!!&6.Y#&M-2/0>+*!()%!*+%C%2-+!+<C!0+=)+##(&(/*(911#*%#7)5-)1!1%-1%$%,Q]#^.%1/4#86?0))(-H*/,d$q&2/A&.*&>((*<&7&#!**&#(3&<#&#3#D/!A%$%)1))+#2&!&.(&$&.#!&(&&)#)%$#..+2(!&)!!++!&-+&+#,S*e%9B&#$>+(!-85$/#/B.X$!$6(2$$!&(%*&#.*!.?::)#&&0122#&+80.6O60!2*&#2+#)-)1!<0/B!%(:9+3!(,g0a$41.$.#.&=<%5.%$(@<(P*(#-%%)1$H)3#/210<J(!(-*&@%721+#!&)!!<%&/%/63)*0**3$1)!+5%!)*&F(#=*.!Q#<!!+1#*#%5F#/4(:()f#!1#(&)$!0)+)$)%)$!&2&!-)#?:&4!42862)W#.C!4.02&4/I*.0.!6)4!+)K%,g+m#-B(V#5117!3%3>9($!.1%!%(#/+3/5:+++%!+*.$.4!!+&$+-.#&))*+0$?/+!0..%.7%$8?!C-.I6&:%,dEe(1%151D0#+3#3.-K!25C&+#(5#309//)!+*)<%!!.(+-*()!(D!#/0!$*5#!1.*&1/b#(+*!0:5.*#*$*%1!3=-&/47)-)%%5&(+-&30&&&!!04)2=%!!&#%#)&.%4))(+$+-0$.)#)+(.$&03#264+$$2%#68.#%#$#).4!E:+#&(%#,~J}&)/21(%!(&%(/$%(.($&(*&$&#+5+#)-))*%%-)%+$+%&))G-)&,XJk.M(.-0!:/$$+((!$#&$&(=%$##(4!2-5(X#!0.#&5&*)%.1!9.-!%&#%-$(&+$#&5!1--!#(5!0&#)+)2)C&,y2Q4A%9*/$#)!$+$,s)W<&$?($#%%+(+$#&4##%8%&*7/1##%J+**1!>4/6&#O2#$.#,e&{=)##%:#%($#.#=0:(&(+%$-((.*&*%()*!*%%*&$#N1%$05:/!%(!%(-%&/3&<(/&%(*)<&#%5!!0.4@&*)&)*&&.*.&$$+()6&#$))(&)$&0#&&&2!$%&$&%$.0!0(5+!)($+$(+8#,o7[((-9!!224&#+))/5-2#,s(c>*(&%(#!*%!%+*!(.0)&($))$+!!(,e&{=7$#.-&$8.#&&)!$)(!-(%&)&4$0+0$(90%#%-!#((#$!*($%%(&%,jEs+#02$8%)*.!*%6%+(**/&F#*1/8)$$.,s%m4&>%-1/!*4<2*.J%#.5$X#*(#%03)1=(.3R$X#F@T#-($&)%.@.-+#)f&w$!AE6.!$&:&+.A.%&!.4$$)E!&.(&(.#C*).$?2+#80^#.8!.(=.+%)$!$2%2!**,ZG#(!)-$*%$%/99<*(-#$*<(*($(+-&*#$&#&)$#.)&)0#.#*#$((/+$+#4+.&!%&.0#0=+!)=1)*6%&&8-,k3Y22F1F74/A%*.701.>=N0/(#&5=5h$!!&(%t$!!^%(8).#0)+M(K/M44#&%%&#%)%$&+%E$,m6c)1+<&/%-.(3(+3%#4.=$4+!$&4))+2N.3$+)-8*./.*&*2***($BC,Hs7+%##6(=#$$2%!%0!=!!-9/9%((&#(#59$*+(1-(-$%5%-/R##3(***&*+&)%#-.-#!.+.())0-0.$!+&$#22.(&#&D##)-%#&&)#&%!$&(&!&G.+#?!?%[#!,^.o?2#5(*(&)($!&2$,s0S@&#3/$/)(**5!@03%&.1!()&$($$)M+W##,g5k)2&$#8#0(ED/3!1:!%*$*=<c#78!d#d#>!1/7(1#*+7*(*@$<45$%)#.*$/?345+).4$&Q#)&&%$&&604+&+C4&)*)4.-,Y1cD/#+#((&(0#2*538<*##*&#%#.%#*.%!%-(C3(*j#L>#$&3(]#-&&(&*%$+<&&8(+%20)%&4$&):+842$!0/&#&*#-.).*)$)%$$.1+R#08)4/6#0&8%4++2E+A*&%-(&%,Sx#z*)($*1%1&!&&+4$,wx#b***)$!%1!-(%&$&A+,d@d<8$//3%($4)*$+$*&)#,t?_<.!#%&#!&)!&%5(!%-$$%(#%&.+!&&&,h<y#<J5&((-&+.&0*2#2088*0-!#&#$(&&$-,a&g7$1*1*&%42)$)$%,o$i:.!+(A%-3!//#7>4&&-%%)(-(+(#-2##*@17)<&31$-<!(&7&##<$5)$$*&)&+:#!$40-(.*&&!#01&()$&%&.!3$$&*$B&*&+&($+!/&E).(?&-80!&(6#0$($$&A0$04&)()!0-.##%2&$*6(,S)Q##78&&---!/0*#>*/(+%(-$*.%#!*3!#-+-!**&**@A+!-$/:)(&!%$!&%!*2&#+)$2+(&&-$%))!!+G!!?M#,v$m=*!*)(((!-)622$.#)(%%+#%!$%/%,d#m?5-$%%%M$)%351%0#1(*$=#6*.5:/##)*3$8*$#*(:$0%#13*$#-#8#!%9*F$/(7$*#(*-&5*-$A::!2.5(9)3!!&8+&&#+/#+)=&!$+#*&)0*!*+$).&L%%&..%+)!%)*($)(%%/##&.#)+2-(*&+&%!))%&&$#&$&+!%&$$)$!)G$&#!#,S9y6+%(%9)(#D#/+<#&.(2B20$8(=!8-!#2$2!.%#(4(%%$%,#S(!*.*%3)##/)*%B23((/!R#79))$!&%)%8+=))%4#MQ##))&#,X(o(#%&%+&&(+).%+)!&+#&1+((*+!!-)%#3&#$(%()%!%-$#%)%%--$%*%#*&!6(&5%&+%0-2<#*--*#+($!+1)*2(#+28&%.$$$+?*8$,n*}(!&$&)%8&7%%):!+&?**%7+/(!#7#,])m(##&-7%(/#&##(++&*$+)3%!$*&$$-&C)C!#*,W(C!-@!-$+4!+&#?!!1,y.W4)$&%?#$%.&#(@#()5$!&$&&%,w/i65)>($(+(/&&(-)&*1.!&(#!-23##!&(!&(-#2%2/!*-)-#.-(#-&.9-+(((.%((+$)/.2+8(+$3)>!(.)$*!12&!&$#&+$).!&E)&&G)4*0$&$$)+#!%/1,|<uD2#$%F(/$.$#!9&$&.!-&+&:#0(,j/[E!%3%H!++I$+#,d8aJJ&-+U#%!*,n1QK{#(v$(W%&0(a#(B(T%%Y$#4(=)I$$-J3m#4O%A+K!^#(d#-!%R#%6%/#_#!3(=3N-/74&A%!#<!.%I##-L$N%2#+(A#0*!/7$9(/$.#2$$-.++!2-#%>%>$$+*(&(G%#(H%J.-%3)2*>%<$4%9#m#)O-(3H+-.N(K&&(-(+$[#1-($%$&.$)75!!+(-/$1$/0>+<!?#$(7%F!+##%7(W#$7*&#+&C&g#*D(&#/!!%5#$#/(3%z#*$%*!>)$*7*757*1$)(3(#&%%*$5(225$+#(**$)(L#0((%<!$%)!.*/(3$8%!**%**3$0%((7!2##*&(-%)#*3((5$2%$(%%1$)#%#-$&+*(3&!&0)/(/&#&&+7*>!+&/!!&-$*)#)0&3#!&1)!&.)/%94!+=&>##$))6&.(#)*$-+)*-%#&//*8%$A.B(/$$+(!Q#6R#3$.8)7!-&$):)O%/&&$>!@(.2A#)!))7%<$4+8%2&$$*#$+4$3!44L$F)-)G$O*/&!)-$4!*$D$$):&D#)&/0%#+--#!%1#5&)..)3%!$)$($2$&)7$+)3))&*)7!6+R#6+$(&Z#.N&N(D$)%@$@)A)D!!)5%-&c#+G#(+Z#%9&+$<!B+))4$q$0840$X#!()Y#0C#$)C#04C![#-Z#0Y$+4%$-00O*A!@.6$e$1.0@){#$V$$#&g#&G%6&Q#(-+8$i%$,jM[*0#!&+(5/#-55>)3.$0#&.4?!!)76+!!.I!!J,~>i$#-/%%1.1)!$-273$1-($%((#*&-)(8$6))#.*$$0#$/!12))#+4+(.62%)C9%7).+#4/!1,~Ju)5(-&15(&((-#$**(%!%+(!!.1!5.&&$.=4C#+&G%.*(!)%)!#&+**#,m+y8$-+%(##%(&H&/(-&#*E@)-1.5$32)$-)#.(&(!*-*26!&&&%.!!&+&#)2)C1:$,jEs+#-(#&(!((&>$-(/.)&A(+&*.$)1)&&A%&-,S.Q:4-5*5<-%7$<*/!F:+$#+)$(&2!!)2%6!$&=$.+E#,k[#]&4/#%(#3.-$#&)$2!,y^#_&1/3%$2)))#0.&##%$(,w]#z%H(9!#&$)2&4*0$)#0.$%%(,sZ#t%2!&**!$#(##&>*($!.+$4(&$*.)!$%,gY#r%)%/*!&/+6!,}e#t%3#+42&&(-/,wU#r$6(+-G#+.+(?%)1&#:$)%!/&*>.H!P03#L+!)<).))02%&&+#,q_#d#)(!%-%/+!)4!,Qb#_#4%)-#(70(%/)*%*&%(!)))E!,YU#F+3+##-1)%01&++&#&&$%,Ug#X#!|$76$)1(%&(%&0*).$/))!-0!.%!$$%!!&30N+-+&&5$()$+((#--%#43.2!.+.%&.D#(&#+5&).:.E()1%($/)-$))1+%0+.22&!)2)M3=(,u^#8--/%3&T#!*%#503+$..+#=)&%!%-$/15(67$(#*.-$(3##(*!!210&2*$*%$3#@$-3!%)&?#./$#2)&&0&8&&$%#40:)#.+G-:$=4$%(-,Sa#4&!)0.&!-**0-5)#%$-+112#8%)&2++#*$-((!%,gZ#{###)*1#8>((=7-%/)$%-1$71*%&$(--$!#()%#%%#!-(->/%4%!!&/(#)(!()%*5(%23%!&/#(G1.$&(&&+*+$2+4&$$*41?$20+!2*)&0$).!)+&#++$&=4&:%,yPc$8!23$(A547+(#)&$./.(+/0%**2)+%$(*%!*)(2#$3)(#-)&+!01%-#P*)%%-&!*b#[#18/A/4-+/C5.#+/4/&36*0!)+!6*,[Gq2)!$.0$)+.!0/+&+*!%&(!1+$)(E5/-(5Y#>0#4$.%$(.%+!&%Q#%$C.&&#$76(.&c##)..)8$0+?*#(&%5$93!-*-#($#/<3&$7-9%$##*G(!#/%#%&!#%0&++$+2)!-)P$#6%%%!(+!#(!()!%(/4-*#-/2(#/$*&#&B%!%##.!*-!$+())(**3(%(&*%*/%$%9#!%&!>>F<#-7((-*$(%%/&D#&##&%/N$#!5-!*1$(+#7#(1/(54(8/C3=-K5E/W#$0%#!&&!%$#+&6(4.)/#&)%!$&&!/$$%(()(((>-/+9=$$&#6)).3(-!/+%++)/(!).$$)8#=&*?-&!0/)$+44+(:)+40&.6+&$)20!42.,v$m=#%)7-/&#1!9*($$%-#5#&&/#.)1#+)-$0$#$)$4&9#80<&!$+$%$)$($!&%&E##$.)1$.+0&!(++)%93.()!))+(+!,}8q5+!C4)(%%&%(#0-)!)36%81:#E)&##.4&206!$$4!&%6(8%854!&9%/**&%*%!*+%(*&5!16#$-77:@6(!5.##-@-%7%#5)##@$F+(8()/!>/9&<65)(&*83:-%/.#**#-.!.(!$4-2<.#+/0$00.#+))5&/?%$!)*&&+#$(8+!&+630#,s8s3#!#/0/$*=-.1#3)!!-.-@!/5H$X#KF4>&$)%#%:Q#8+=#4A8A#&(+&2<6%(($*--,R*UC6&-(+##%+!#%6#%#&*>1r#5B&($$$3$B#!).#2+/#.)-#*)B$O$$&1!2&Z#$0!%)4!-!)$($+!#&:(!&-$+$/!&$.!8*!((!0*)))!).2($)0$2-%.2%+&2!!&)$2(,^4y2%#!%-$#(!*&!(*0$/L1G))0E)!.)#1,U*c5-1&*%*/$N8)+:%I&,c&m6&*%>-!#%*#%)$0(:+!0++*,U)Q9&!#%)(###&*!5*#%)%((&-=/+5.-2(8!(*O3.-%**.7&*30($*/%#**--$06-:1&%.-#&$-$(+/!B:-$$$1.(6@.3--#$+1$$.*).)()&&8$++0/)24(!+)!$).#&&8$&*?%((,VHe+8($(1$((/&-+$$6$,u5m2N/87--1#119&0g#&$8*M:&9)#%#,ob#^3.!%(+!$*(**9%!!#*($2%#!*-&&&#.+.#&(+!($%%$(%#.)%*):2.(,Ud#m3&#$*-//)(#-/($#.*#0+)+)%2+.!,Yg#w6)!#1+*&5-7-(!7*5)-*%#(/(!+))($#/-&*1$+%$--9!&&*##+(*+*/#/1/.!)))1&D-3!%-*)3#$++!C:S#&$%0$&&!)00$2.$**)(:+:6+4)2#)(!)+#)+&!+)!$*+$$)*$$&)#,ch#S86%2+(/&*.$5*5#35>05(-)%(6--!/*%=.+!)8!+=#6&$K@,qLa:-#(-3#%-&/%%1(H+1D)%#(3&H*0%#/+5*%$#(%!-90N&>%B+/%#/<+7#*-F3/-!(/&$&%&<!%4-!$8(#54-#T##76T#=X#/!p#/!-23)7%/($8>+!)-2-)$$:#-++.I#*))0!2/$*%5)J/#%1)$&+!365!%.*&!+)+%&$).2)!0-.!%2E20+.%6&+%2!4-.-!.:*4+6#+&0!:/0+4%.&&+D08+%+&):!5))&-$&+2#Y#.0#+)[#+!&4&=%.$.1#*:$&*&&0#.!*($(.&.#80A)#(($$%A1OV#2.+#!%)!$(8!6).%+/2#&-8#.)#%2-,S4g$+#$-&(6#?3?#)+8++*2$5<!p#.3/((-*%#/5@D=!.p#M!=:C#4-2!.*.??!#,QF{5*%*$()1%(&<#!.2&0%+)2#A05&-.(*<.80($++8$=*$00&C*?&O%:/!%H/((<#///##)1##%3(%-<#,gT#s&-)(#$)%&(%#0/=%6&!22E$?-#+&&)$+(0+%/)1#79-!%-#)3*&3##*-#,ca#k58B!7&!%/(*/!#%1$!(($#(#!!)1-%+)$%!#+.2(4($)&+%$$*6..6!+),Q:}01!(.5$062$&#$**%+!)5,eS#Y.01$$$#!*&*.%.&.(%%.*(*/$#*=/!(A@&-&!.-%%.-(1/(()(#%%$*5)!$))$:34!458/$///+51($+A#.1$!0%&%#$)+)$++)$*0!(:&&+#,a4Y3-((!.:+++$&-%**!#*,x%g%&1(*2(&(&#!@D2T#IAE0%!5+%&$&+&#,g/e2(*$/(-)7!X&7!!-n%u#H310B)-4<)(2/4$&+)%2&.#A-60))+#2&&=2!44(8!K-.7O-?/0&+.%4&+C2C(&*E%)(,cIg&)!+*27.9(55*/&%0%A+A)#*),Q1p1%!(-(!*)(2026)41(/-%,o/m=#&<*3!#)/&!.%&@&%4:)M#4$&%0#6*#*)!5**/)#%#,u0i>-(7#F23#L$9($2046$814)#04&A/8!)%%-&$)*!*,w0q8#$$8#+9=*$6&E-!-899$#-*-(!,i:n(+10R#(/(.%!$7*1!9P|$-(B-<0(2!4*:&8)&0?!.*:!6+2$.G.&%$++)&%)0$$!()+&#%)&+#)+!.+$.#)++)(,VQ#w//D#J!*.-#(!)*+0>23&/.-#!2#2-O.+!$%+!&$#)2.)E0)I)2%#&+!&*5D)!(%&#*7#.33(!#%H!!-*!85!(>!-3$%#/FE-&+(1&$$($##&#@-D)7.L294B)-.7.3:+&%&))!+*.%09?50)#!$-$(.&!1+%!$&(#%$!)))%&92%)$+/$985G$.J2)JGD&/+(+3&##)&%)505!/)%$&)#01#(-(*2F=!4(0/+%)*%@82&&%%&).583+*87GU#&#%s#<^#!!.I!A<.5?104=!0/.543!*+1G-)$,W.[72/#*>*5!%+$0&&C&,{#q+#Z#/7P#*(1#7$<-#(-!*/%$#*%#*&*($((#$*5-%@-%%$#+*!!*(!!%1)(%()!.*!)+*)%2*$!%*(-&*(%)*%%&$2%.%#()$0(0)!.40*&&?$!&$%s#!$4%)7w%I!q$t#$(.*A-&-%()#4$,}R#w-*(#**%#*/$!(*!%(5#%%#5(#&%$-23)1&$((!1*%!%6>!1.<39%1#2+8(!!C*4#(#8%&%:$0(#%0()#1*%%)$*-%*-#+#((!!+%(!0--+E/G#**.)%&&*+$$*&%%!.(%$$%)!(*.#.$$)#!2$$)#&+#))+#84%0=#$$)+.!.:40!)%%+28.(&/+!!3!55/%-$/#(=&#%&10%(52#&-.!.)!%,s+s7:/%!!((!#$**!(52$++)$!!&&#,yW#y75*/-7(X#%H1-$!&3#B+1)_$&9?$)1$<.X#)%)).!218F.52.06!80S#42(=!)/C!?(60!&-.).40g#1&38*4!?)?%.(2#$%0*O%O+C4:*4$.%5<!*(#$%)%6&0%+)2!=3&-9$@%#%1#*/-%9#71F+-1./!#,m2X0#S#1O::$0.2(:).#GF23!%8c#8+/4&$5(-69!%&!#.&++$$=18/.%=)0=$+%2$+#.+0#?.2+$%%/&>%*&!!B&$!(#/57!#1/J139-%73($$30<!1&)!##D$!!(-/L3*-&(&&#13!,f$e*#3r#!#&!%>#%%/+(%(1/+18-!*.J#(1.O%:(+&$#!&216#(!.w#!%C0.0&!W#i#!!?u#R#H!8v%&(,{3](*!%/$72127#9/*!17?).!2#&3%58)+!..+%&#2$.+)3=8($&)%)-!5+-,eS#w$83)-!L+(.<(&!#-%PE!+/2/U#&)4-!/.))#&+,gZ#{#9&3%%<*#$**%!((-/#(%1+*!1/>#78$$)%?*%&&4&!$)C.:A0/$+#))&$-&!%..&%).&4A$*)+.-!-##.&$%#%+$6-*(/!#%)*3###,o.~*?$0(9%/-*.P(!p#7!!|$3*5!5&!+()1/9=3g#!IZ#Q$#4C&4*Q$!0*G%[#+,oq#X-8/G>$%-!D814#+$#,w)g.&B4<(*%b#997@&11(*(L&5-3$7+1(323&3%/%%1((!332*%!((+$&#&-#/+!+&!30%.!+2$+)Q#$))+?!OE+GAS$Y#C(2/4+,U%}()#6)4*4#6.M%:0./$1+%!15/->(%#/*%3J*(/2%%($99-<(&$(7#%&$%(##)$(($*%/)%0$)(!)$*!125$&&7%!M$0&$4C(6&)#2))&2A+4%./,~J}&(%1)(#1)##LK2!))#+.$)))%46+%?+%%&-*7$5#)%%$-##$(%()*,{#c<3$6!*)0.)0?.:#%/(#)%(($#5%)(#*%#$%(!$+3)3#,Y*YD.)&(-%F%:+$+.)%1,S2sD!(1$#%9*%&.)%&@+<%*%*13*7&/%5$30-#!%7!&%(*F&*//$<1)(7/$%7%!331+#!(#%<!/*%()7#/2(%(*#)-#*3-$(%*3)%0*3/$$#B5<#>.#..#)$-$.+<(!+8&-$0.)!#%.)3%91$..!*$%&.)-##+I$&#!$0$($$$%%N!#&)$*&!&I!@!%)4&2!-!)&?!%$.$>#6+8(*++$%&&$Q###$2&%$)$%!<--&828+(!&&2&)#+&3!00)$%$=&5#$+4&($+&?$7$0)0($&-$$&*##$4$(&2$)(#+A$9$E2&)0%(&:)#*2.%/0&#+4$0%/+?&2*#&:.#$+&:#33G4#-+$.)($+&4#-(+!#-02?%4*N%4#&(:$,w-sH+!)*=#*#I%R#-$)H#4+B0A$,o*aI8##*2&)(K%4*F#b#LR#0*)a#+]##*&i#+/$+&@%!)1##(@%H46#%+5%-+$)a#$$%<#2!2(0.G3-2+)0#,i-gIA%&+.$$(=&Y#%)(D-Z#%!&L!<&:$N$*$0$7$A!++=(,QMa0&*%(P&%&*!-&#)-&3#/$X#A)4+++#&)0!E9.!$(0(+!#(0!)*$&)%&&.(8$#3,qu#t64+#*&))!(%+$((!(&!9>/($#%#0%!%/&%%(&&%7*#/#!$#*1$%B15!%&1)3#&&*!!&.$%$&$(!&&)#%)6+!&0.2$:4+$))!%.:+)&0.+)!%%)#$-,uu#x3$$2-&$)/%!+-#-4*!2)%)5=*2+.#%5(##-*$*#%*&#(-371**&!&(#02!.@44.)8(2$#&$*&(+&#!+-)&-16&&%%()$&-.)$)-,o>c/27G-03+%!(>H(!!&(*%-$17%*35%*37!7*9U#c#80M*2!))6.&%$!2&$$()),[Fu4!-3/47$5:5$%)!!(0%1-!31/#(*%-5/%*39(*)33#*0(!/.%+><%7$#(/%*!*+#0-$!)*+%#+#H%/&/%J!&8A.$.-$!65)9AG-E!O.$6..2#&$#&0)2%+)#.)04)*2=!#.02*6806&,XH}%#%)-(*($#--6)))((+(!!##&/+*!(*1*.11(%$%0%(*.7&%%#&)0%&$.+%)-)$#$.(?+.+C*2-,ZF|$1*$*((8@%*4#&-6!40#D8!6B(*#3&--/&*%*&-+%35$(*%!--#50%+n#K34-2&.7?!+*+<[#<I92&.*6!+44&$$-(#$%#%+$.%)*)#)++=$#).=+::&0&##+(..!0*)-.%4<2!+&+#+$6-/9+!)-3$7(9/(7$*,^_#[&)(%*+*$7*(!/*8#!(/)1**#.(%3.#0&+-+%!#*()(%%)-5#$&62)..+(!*+&&+)!&+&#$$)!!4.-,}]#W&12.)$4)$)%*5$/%%,aZ#w%!)KI+4$35/*/95,o^#W()$$%!*)-%##&!*%&!0*$#0)%,q]#^(+%)$#%(-3*$=%)0(,{^#q()(!/&/1)!./+#+6#,y[#W).#)(!-(*5=+$,S]#g+2(.&#3)/*5-(%/+9+(!&+&)#&*&).((%)-)#!*%$!&/$#+/.#!$132-(-)%#!+)+()!*%!(+(A0%!C&6.$,{m#R%(%*&#+*+#.+%69,Sl#|#.!!-*($*/#((1*3!@0$&A!).$-2$+++$#2)#,Ug#V&!}$m#<?7#/K1&/3#&/61.70$$-2%%#$%6%*#&%(%-)L)32!)*$/6B.*%*)&**#$%9#($6()-3(D&,kl#X$(&!.*.D6$$=183$(#*,q.i=+91-.(!1+*!*@5$-<)H%*+(%-.1$($$&3$$%*#*)&&#$>)%#$.(+&)%+-+))#.)#!&*&y#4.#*!+(y#!0(!%,RCc+.!**<!!.:#,ab#a7&%-#*-#3N9%/8/*(5!---#()*(*&&&-!+..$*$&2/)%%%+..:+24A(&&(+6!+++!&00-,b%{4*%<!&+#8&!-!#).+(**$4M%80)$(E$$%)%1-$1%#!*-#./(/)(*-!-,f?X-+3%9=%+&0%&*&>4&+%-R#79-$%(P)+804%+N85&7258+E.8[#)6-!*,y3^2)+%!$2)!&(#1/#,a<Y/*$#2.4&($3(-,w0q80(0&)##-/!$&%#(<B.D-X#$$)-)&&%$*%1)$$#$$&1)!&/+6&6=:0C%+%E0+#:<$*#7$#,{g#s=.@#5$-Ab#105!-B05)!$*%*#01$-3(0+C(4&4$E-.!0$82$&.*+.$,o-W>A%&%!-f#$++.$+)((0#!+,rx#aD6#4-)!/)e#5#(0##1+#$%)&!()&*&$)-&6!.!#($&2!-$=%?/##4#1%%(1&)(F&0%#%*#.%5%)!#%.%-$#%(!!&*#5)3$-&%.7$>#-.&!&+*%%&%%*!#(+*/*!u#&#,y:gD@--$#.6&:(,{s#oD>).$8#%(,i@uD#%3!/&-+.&C/,ax#YE%)?+!-9%,_x#kEA*V#%!.:$,W>aF:#(*1(#/=3:*-#1$$#J$<&4&3&!&B!*$$.:&&+($4$#)M$,WE[F1#!+6$2(5#,og#mF:(&*]#)5#?.:!,kX#wF/(>)0$?#,si#^GE!&%Q#!%(7#>!P+++)%,of#gG4%2.u#/@->)&+/!#(6*/%-&F%/&/(7$<.+!!++$#&?&:*,wCoGz$59(&#3(-$%%-!$(3%!%-!&#-(Z#!-+4&2+4$-$6+1$4!&)4#.+^#+)&i#$g#0=(9-,eb#[7(+2&&.!2(26.8(&$$+22):0+%)$)*$<(/*B!*=*!1.B&*&!+(&!)*+/?10L.X#%5-!%0!!-/-5<$#!%@/F.3#9+B3N*N&/+#&1$-)>&>(3!7+%4f#23/(-.-!%5/>)B!(0<!1)R#37/5!%(/#3.$&-(7$%.1$*0-&5(7!#)(!!&*$1-NW#@2#&)#$)@(7/-$-%#)+)-!/$%%%+9#$+-2-#<&3%!%Z#**(/$X#-1$%*.#(%6(9!%(&*7*E/%*-%3&/*90/!*%5$3*9+!--.3.1!*&5%-&/*D1&1-!/.(!-1#(&%(*!*+%&-6!45*!#%2(-%!%9(#$#-110*&-$)#5:<3/-$/.9+$)3)#%($1#!$7.<!7)1!<4N6)$%$&!)#+$)00$1.2$#$6)(&3%&..)6!&+*)+&(&+)!)H.(%/.3%7&(09)#+)$1.>!(%(!%2(&$&2#0&-.*!!&74&)%&$)1&1##&9&*2(!&.*&++()#040#+&#4):!D+#)1%k#M)+B4.)!&-&$+-&&$%$$++$7=641+/$%)))*$G.$&2#!)0#.$!&8(3!&%:#*(0&Q##a$B+-%*9-@%z#.>&()7$I3(#?($%**07U#/2)#&3$/+#$+)a#/0&/.!)U#68#.#%%0#)6/++85+Y#%41<!/*8-0#=&&06$!&g#0+#)$*$C+2!1#$-/#E#.+G!M+)(((0!&)0!+)102&i#(^#/A/22/!-.*$-$%#+:/$#)G0??K#?%%11-4-#L8--(!*>3*!$(3%($)$F$&%:(E#K4)+2+*0&+K&2-!10%:!>&$+)$(0F)P#%224<40+?)%2+$./*(!1S##2(4$Z#0*)6$6%+&1&2&=!S#1C!5*#1!%20$*(*+#!&0&-0)0@0>&!+*)&+y$)9-6(3+G)D.=$@&+&4!.&-&[%2<!+&S#!.!*%4!Q#):%(%+$#&7+^##1&$+c#2O(J(g#%7*?!.&g#!2%%#2!$(0&)*)!((9&=(3-d#1!#D-5#P3A)k#+8&<!0)?!*!&%2#6&+(%#)%*-0%-&2.*&I&o#%*!#(A%W##6$+&#.8$:*2$)%+&2!A*-%2%5%6#$%-#9&:-)$)%1!8/8#&(8.228-8!A&I-#$.$*$)&I#(+($4&7!#$M)()i$-B!-%W#$1*$&*$!(1!$%6$=.Q##.(7%E%-(C$.((!2%{#)[#(0-(*=($-)#*-2+#.G)o#%:&+*8%)(6!.&*0*!).^#(Y#$k#/2(!t#B-D./#2!&###7&D(E&)%(#?&!*)#)#&&.1(#8-##)(-*N.&%n#5-(%$!%-%H1%*<0L%5-%$).>*#(-)*%*$(%#-<5#(+*)&.#**!-.%!--#%$+)(!/**/+1-(3!1((*&1*$5(%$$##-*/@39}#+A40&&%)C&s#W#E+#$+)%&+4+&4#7)9#(1)%%#1$D5/%&+/!.61%*&F#f#L%(6#&%<#/$/(-$7#%&=$7+3#5)-%$#*!##)!(#P&-(*&T#!/%H5*-F375T#<!%0#6!#3.!#+0$*%.%-*2$.+(-)!&+!+8!G7%(*$.(%*+%//*3$1*DD@5>H@35J35&!+*%!&11-$$%#%,uS#SI--A)?(&(n$-OA2#$$.#,WO[I>$%&Y##9%,eQ#gI!*6)C(*-1!6(B%j#)3)9$K0[#$,k9uI8#)%7&D*<&W#),^AsI#%7%B!!+Y#!,y:uIA%_#(&%>#&$>$W#&$):$,y=yIa#(_##1&2&,wAqI3&Q#)0(L%,yPyIA(5()%n#(P+I+/$W#+?%,^?SJ4#1!#%R#$S#&,y19)-!15!%-3&)6+))#0+,W9[16#)-2!+3?7#!&*%%07)-.!#()!8@Y#%+1/Lb#7b#*3*39(%*+D$<#-&%#!1*(-8-./4*:90*0(6$2/:70(.#.J[#/$+?:%222$..78O0?%G3Y#JI#,u4Q.+5#7)>:3(*3(#%*!#3-<$3*B*%/3%5#%%&(%%<%!!23.$C-!!%/!&($/<>*#30*%#(-%%(3!#)<#361#*-(5*%/$$81:!+()%:/$+.#.++#+.0!)&&6!!}#8!!Mu$!)&!%i$!,i3a&!73#(-6*430<HF-$5*()/!*(9:-%-$-#32(0/+#.94#+()/&%++&)6+.2$45=$$(4!&).&$)+&4/+$=?#0%)0!!&.!#B4-!1&!,l(s))/#/)(&$&-!-7#1&!$N$B(#$+$(!$04!!$0)8*+&>+*%9!%)&$%!*0(&2.0==&2#+-.!27+(,x4l=4%.-(#309)6#,oo#Z&0#+-7$%)&&,z&^&)1%*)&$%<@7.!+*!*0+&(!!&$$%$.++.=$+/,nMk)6-)$.%%//!D..2&!,j=o#%3(--)1%($#%&*/!18#.(!-2&20&)8:(!&)$C%*7$1+-,[.a:*1D$-*<##%5!1&%+&+2$++=)+*I&6(,i*W95($(*%#(/)%%3!&&*0)&4#+&:$$&+*,q+^?(#$(3-&&%.+&0!,Q/{BH$#(5(&%-(+(1/P1(%&#/!$(/#&(%($%(!##&52#6/$%7*0!((>*3#2#%#!5*3-/7$/*$(##>!$)-0)!#$&&-)7A%$#0.#&+#)4.$+(.+$&)1)$0(842=!$&!)*$42!48&#&80()2..&0#+0G%)+%&.!S#/2*#-&##(+((-.-,i2v/&3#-5&())4)).(,^7y491$3*<z#N7+&:+!&+%.*#%8$))#++$02%4)=%?+C&&%,{.y+!r#5!%%!(-/$***$-*-0#&9)(!**$1*#(@<>%$%-17!3*()-*-!!)*49:&)C!/0!=(2(.*$-0%28A::&c#)+3=%C8+o%t#,6Q(#/.*$/&(#N)1/%14&C(+$0($&4-+!+8#,iR#[-&$&%!/2#$-(B&!620*000#67!343#<*((&D#11%!0J(.3+5$$2*&/*!73J$7.!&1)(&9%0#%&*0(.!01%*($-(!03.%(*.#.%!16*##00K4:-=!25?!&+&!2))%#(214#.%&)$$6&&6$&)+!!)0#,^E^6*%/&1%!-=$)%2&)(+#A&&3.$.%$5&%%%/&/%!&($F3(+&4(!!+/$--!(1!%-*&5(%&!)02()!+1)!))$4#.0*$2!#+&&)#2)+(*(0%,[C}41)%(3%(3@-!*3%7+%83!767&5)%&H#1/3%!E%)-$!)+##+-$!%(0&08*.$#$+$!&/+(03##3*00)8&4(.1E!!0)&.$&).%()+&4-0##%)%#*I(09?3I78%#1,y^#_&#)$&%$))I))#P9,q&e2%%$11/-K1+3=!+20&.%?++:+$%+$&-2+!%/1./$*99)*+!!%)$&*)!!1<3,s7s6)-#%$*0#.(%$%**!)7$#%*+%&/-#%)>$*(%&B%>*<&3(1&#/-*%$#+++%&/(1&7/5%@43$%/1#-$%+B!2)5!&&*.$)5)$))(+&(&&&(+&&3$$+.+S#!%$&$4&1$!)Q##80:)E$)*4!)*+$E-8&6#=.8#&&2*,i0S7.$&*6*#%B!>5$&.)3$02%+4))%,e37q#L!-E<*@25%-$-#*)3$34--(B//$-**$1#*&5#*.!6(.(&#%7)J43E-+*I$+.$68!)*&$+)$$&#.(.k#$,y19/*($)Q#A=#)-&$8+)0!)(6+.#.++-!-.1$39B!<j##,c5e9T#-3-)&#$*%&-.*:$%(5!D1*&$.9)=.#&9!1&&$*&4#&$/!%0$/(&3%/1/%$*($/%/))!+.$.:#7:!.D.V#3*&@&(%3.!&+.)!#.A6!+-04+A!?#0(&$4%+&&%6$&%&$$+)&[#)2-(#$*:()/8%4&0-)&I-!(*()%*%+(%*5!-(%-,]?R2#))++#+&41!(+&+*A32/**!/$!*19-3$-#7+/!/0!2))#8+8,rm#o+($#0&00(+-3-,TP^:&(6%6$+(8%0$?%:)m#@&*0!$*+!$##%8-.F*7/(!(+(m#8)&(0+$M!IAm#!&)+!00)444)(2$+%!@+#!*)!$*9**$!%(!!)*/7%/7&%*()#)*+!#)&*3%!&-%$&($#*@#9-!+$(**)##/!&17%#$&/+$))&-*0<5<&4%!!+*!!&)!($$&#$&$#$))1%&5($+*5)&.((!%8-%%/.4/!%%#(&.*7&0#&(.!.9*6$/(&-(#&!%0!!(&)$%**3$.%(((&$%.!$%5%#$!%-/#)!(3%*-!&#(/*1%$###%$$%13#/)72>!/#0#%#.$*0D!7*//#!&&!-.(&(.&&%#!+%%-2)+($!(#$$:>=>**+$&%#1&+!%$5%&)((1#&$%+#(3!1%-&((&#.&#%&#&$!%(%2**%!&3)$%#%%&*%-&$!!)1&*%5&/#!)#(5()$(!$)(#$(**5-&$/$&%3*$#(%$##**&)($1)-(#F.*2!+34-6/0<!/3>2-6@=H!!-]#!r#=$&T#%*4/+(!#)N0#.<=$0/)#)$))(%.4$5!#(-&$&32#6/0):*?+6$W#4!5$&+%&)$(!/AK($%*-&!#$.+%($(%!%%)!))&0(&$$(&&&()k0!!+)#$(,_q#Q>+(F(#&+)8$,jb#[>%(%&*%!&&+)&)-,rc#m>+!83*!0(#-70$$!&1&.$-$$),bd#U?+1#-()$&*$$&(&(%!)+&+#,hl#^?.!##)#1#&%7%$#*%&&*$#%*.0)+*#0)%)))%,pd#g?$%)$)#!%(!)#$%1&#(%!10)&&#+$,Zd#g?.#+--++//*!.*6&%,hr#g@+#$*-#>+?&,|t#{A=$2(6#7(9+3!#)&#,Tg#^D!x%8#6$#%E5&(4))+6$)#&(A3?>##)###)(G-#9*%%!%+)$*2$$3%%*%$!&++&!/&/21$#+.!*&)$-#()$+((/)/6#%+73&#+&$*$!%3&##8*-(J8>))&!)&*$&&!*&7(7&!&(#T#!3)&+-(1$&&5!&$%$!&)!D%#$&&3*)#(%0!*-7$%(#$<13!%$!$6+-#*$..!+8)?#7)2)P-51-!)(-%$#/#-*4%!%5-$#3%@/%*H/%#)#%##$9/#&D*!$&!($/-(!%$#%*$%(!)E4.$)!##&#.!%&&)A0&#!&+)4&%&$++$(&.)&+(%9(()$$)!1!!/%!1.%#-)7*1#+&$)*!&./2++1*$(9%*$>00+.##%+&)%)&-$)!B!&&*&(%(&$&*&+!($.$#&.++!&&%#!)+$!&:%8.=$)&%.-$0&!&%$1#7**)$(/&>#9$302$J+G+4!%&?)6!(!#*)#[#$5&/+$$4*A#%&7!-$&)H$/.Z#4+!&.S#$M?%#:$6)&($&+!1$+&I$A.6(-%$#4)8(G$)#%%0!##Y#!y#-W#!G(!5,[EY7)!7/=-)+.-6%@/7!(&+)*)1(($%%$*1!+#-/3$(#!(2(!*)(/7>$$27&H8>4/:H)$+(&$&/$3.*%)(-&%(-#(%!/7!!q#Y#0U#<85U#$.$63)$#7.!&3=!+-)#!)0.G4,l@c$$(**F-%**)1!3+01&90#!%/(%*5***%)/%/+(=*+(!00/:$4)6*$B%16J!-.$4*4/$2E262&1(+5-5.3+&$.*4!.A.)!!&*##)))+14#+%)1K$)(4%A+/$U#$7%&%!%$$)*&&+*$)4-*3*!)%:&+(53$()##%3($*((21,UV#u-/%%*-$$(33*569#%A@&!45.B$>#&#%!5%*F5()#(($&%(!)%%%-).-##1++/1(*-(!!8)+1+.$$+4$+%(4.$!&:.$8(2+=-.&&-.%!%.@A!)<0$+0#)+-+&&-)-%-&%+!+#$##/2++.*)+0(&)0!0..*8#%($-?-,W=k*3(#/5-L//-1#<-9%1-7%-$/Q#%)$$!:+)!2&$.%=$E#+*)&4:4+c#+:T#,g2x.&/#B1&*/!*.*+#)!!.6!*@%*73>JD>>51(/$%(/!%%P&3*>#-(<+!)(!!%#0-6+)#4He#20)(!*6%6!4+!q#+(+3%3:#62)0&&=*=!+86.)0MAO#0D,c0l101)!).2&)0#&3.3(/1$(,S3b&07*(#-$1&%-*!-(*)*&!b#7&/5#/(#-5*99B&/)>#<8%0!c#M!!O+%!(6&!*2(4#+++/4(050&&%!=(!!%*$12&8%A.+!)K)&*O7,[2X.J&*&!&7&(.!0*!#+705GG%6:6+$.0)6$!*4!G1$F(-)9-1#/99,oFW330#63840!.6#2&0#0(!/)%+$+3**5%@)(#%*$()!%(&%%%,qHu2*+*%/0-!(*/##-5&!)(!*+&)%&&)(!#+.+A(6&=4&!)50%%*&/&%$1(#*$';
let worldGeo = null;
function worldRings() {
  if (worldGeo) return worldGeo;
  const A = WORLD_A, H = 44, idx = {}; for (let i = 0; i < A.length; i++) idx[A[i]] = i;
  worldGeo = WORLD.split(',').map(s => { const v = []; let i = 0; while (i < s.length) { let z = 0, m = 1, c; while ((c = idx[s[i++]]) >= H) { z += (c - H) * m; m *= H; } z += c * m; v.push(z & 1 ? -(z + 1) / 2 : z / 2); }
    const r = []; let x = 0, y = 0; for (let k = 0; k < v.length; k += 2) { x += v[k]; y += v[k + 1]; r.push([y / 10, x / 10]); } return r; });
  return worldGeo;
}
function addWorld(m) {
  if (NATIVE) return;
  try { m.createPane('world'); m.getPane('world').style.zIndex = 150; m.getPane('world').style.pointerEvents = 'none';
    L.polygon(worldRings(), { pane: 'world', interactive: false, color: '#3a3a3f', weight: 1, fillColor: '#1c1c1f', fillOpacity: 1 }).addTo(m);
    m.attributionControl.addAttribution('Outlines: Natural Earth');
  } catch (_) {}
}
let tilesOK = true;
const followZoom = () => (tilesOK ? 16 : 4);

/* DIALED map style: OpenFreeMap vector tiles (free, no key, commercial use allowed), recolored to the app's
   navy / blue / purple look. Falls back to a dark-tinted raster map if vector maps can't load. */
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const MAP_ATTR = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';
const isDark = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); };
/* map colours come from the app's own theme (background, cards, lines, text), so the map matches
   light / dark mode and the black-and-white DIALED look instead of a fixed navy palette */
const cssCol = (v, fb) => { try { const t = document.createElement('i'); t.style.color = `var(${v})`; t.style.display = 'none'; document.body.appendChild(t); const c = getComputedStyle(t).color; t.remove(); const m = c && c.match(/[\d.]+/g); if (m && m.length >= 3 && !(m.length > 3 && +m[3] === 0)) return [+m[0], +m[1], +m[2]]; } catch (_) {} return fb; };
const hexOf = c => '#' + c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
const mixC = (a, b, t) => hexOf(a.map((x, i) => x + (b[i] - x) * t));
const MAP_PAL = dark => {
  const bg = cssCol('--bg', dark ? [11, 11, 12] : [239, 237, 232]), ink = cssCol('--ink', dark ? [244, 243, 240] : [17, 17, 17]);
  const lum = c => (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255;
  // the map is drawn for the mode asked for; if the theme colours are the other way round, use safe defaults
  const B = (lum(bg) < 0.5) === dark ? bg : (dark ? [11, 11, 12] : [239, 237, 232]);
  const I = (lum(ink) < 0.5) !== dark ? ink : (dark ? [244, 243, 240] : [17, 17, 17]);
  const m = t => mixC(B, I, t);
  const cool = dark ? [24, 26, 32] : [214, 219, 226], leaf = dark ? [19, 22, 20] : [222, 230, 220];
  /* with a colour mode or skin, water, parks and main roads pick up a little of that colour */
  let AC = null; try { if (ACC && ACC.kind !== 'default' && dark) { const h = String(ACC.a).replace('#', ''); if (h.length === 6) AC = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); } } catch (_) {}
  const tint = (hex, t) => { if (!AC) return hex; const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return mixC(c, AC, t); };
  const P0 = {
    bg: hexOf(B), land: m(dark ? 0.03 : 0.02), park: mixC(B, leaf, 0.85), water: mixC(B, cool, 0.9), waterLine: m(dark ? 0.12 : 0.14), waterText: m(0.45),
    build: m(dark ? 0.06 : 0.06), buildLine: m(dark ? 0.09 : 0.1), road: dark ? m(0.14) : '#ffffff', minor: dark ? m(0.09) : m(0.01), major: m(dark ? 0.2 : 0.1), motorway: m(dark ? 0.27 : 0.16),
    casing: hexOf(B), rail: m(dark ? 0.12 : 0.14), border: m(dark ? 0.22 : 0.25), label: m(0.5), labelMajor: m(0.9), halo: hexOf(B)
  };
  if (AC) { P0.water = tint(P0.water, 0.22); P0.waterLine = tint(P0.waterLine, 0.3); P0.park = tint(P0.park, 0.08); P0.major = tint(P0.major, 0.28); P0.motorway = tint(P0.motorway, 0.38); P0.border = tint(P0.border, 0.3); }
  return P0;
};
function recolorStyle(st, P) {
  for (const l of st.layers || []) {
    const id = l.id.toLowerCase(), t = l.type; l.paint = l.paint || {};
    const set = (k, v) => { l.paint[k] = v; };
    if (t === 'background') set('background-color', P.bg);
    else if (t === 'fill') {
      if (/water|ocean|lake|sea/.test(id)) set('fill-color', P.water);
      else if (/ice|glacier/.test(id)) set('fill-color', P.land);
      else if (/park|wood|forest|grass|landcover|green|cemetery|pitch|golf|garden|wetland|scrub/.test(id)) { set('fill-color', P.park); set('fill-opacity', 1); }
      else if (/building/.test(id)) { set('fill-color', P.build); set('fill-outline-color', P.buildLine); }
      else set('fill-color', P.land);
    } else if (t === 'fill-extrusion') set('fill-extrusion-color', P.build);
    else if (t === 'line') {
      const casing = /casing|outline/.test(id);
      if (/waterway|river|stream|canal|water/.test(id)) set('line-color', P.waterLine);
      else if (/boundary|admin/.test(id)) set('line-color', P.border);
      else if (/rail|transit/.test(id)) set('line-color', P.rail);
      else if (/motorway|trunk/.test(id)) set('line-color', casing ? P.casing : P.motorway);
      else if (/primary|secondary|major/.test(id)) set('line-color', casing ? P.casing : P.major);
      else if (/road|street|highway|tertiary|minor|service|track|path|footway|bridge|tunnel|pedestrian/.test(id)) set('line-color', casing ? P.casing : (/path|track|footway|service|pedestrian/.test(id) ? P.minor : P.road));
    } else if (t === 'symbol' && l.layout && l.layout['text-field'] !== undefined) {
      set('text-color', /water|ocean|lake|sea|river/.test(id) ? P.waterText : /place|city|town|country|state|capital/.test(id) ? P.labelMajor : P.label);
      set('text-halo-color', P.halo); set('text-halo-width', 1.4); set('text-halo-blur', 0.4);
    }
  }
  return st;
}
let mapStyleCache = null;
const loadMapStyle = () => mapStyleCache || (mapStyleCache = fetch(MAP_STYLE).then(r => { if (!r.ok) throw new Error('style ' + r.status); return r.json(); }).catch(e => { mapStyleCache = null; throw e; }));
function rasterBase(m, el) {
  el.classList.add('tk-raster');
  const tl = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m);
  if (!NATIVE) tl.on('tileerror', () => { if (!tilesOK) return; tilesOK = false; el.classList.add('tk-world'); if (m.getZoom() > 6) m.setZoom(4); });
}
function mapInit(el, center, forceDark) {
  if (!window.L) { el.classList.add('tk-nomap'); el.innerHTML = ''; return null; }   // the route outline underneath still shows
  const dark = !!forceDark || isDark(), P = MAP_PAL(dark);
  el.classList.add(dark ? 'tk-dark' : 'tk-light'); el.style.background = P.bg;
  const m = L.map(el, { zoomControl: false, attributionControl: true, zoomSnap: 0.5, tap: false }).setView(center || [43.65, -79.38], center ? 17 : 4);
  m.attributionControl.setPrefix(false);
  let gl = false;
  const why = m => { try { window.__dlErr && window.__dlErr('Map fell back to basic map: ' + m); } catch (_) {} };
  try { gl = !!(window.maplibregl && L.maplibreGL && (!maplibregl.supported || maplibregl.supported())); } catch (_) { gl = false; }
  if (!gl && NATIVE) why(!window.maplibregl ? 'map engine file missing from build' : !L.maplibreGL ? 'map plugin file missing from build' : 'WebGL not supported');
  if (gl) {
    el.classList.add('tk-vector');
    loadMapStyle().then(st => {
      if (!m._container || !m._container.isConnected) return;
      const layer = L.maplibreGL({ style: recolorStyle(JSON.parse(JSON.stringify(st)), P), attributionControl: false, fadeDuration: 150 }).addTo(m);
      m.attributionControl.addAttribution(MAP_ATTR);
      try { layer.getMaplibreMap().on('error', () => {}); } catch (_) {}
      // follow light / dark changes live while the map is open
      if (typeof MutationObserver === 'undefined') return;
      let mode = dark + JSON.stringify(P);
      const obs = new MutationObserver(() => {
        const d = !!forceDark || isDark(); const sig = d + JSON.stringify(MAP_PAL(d)); if (sig === mode) return; mode = sig;
        if (!el.isConnected) { obs.disconnect(); return; }
        const Q = MAP_PAL(d); el.classList.toggle('tk-dark', d); el.classList.toggle('tk-light', !d); el.style.background = Q.bg;
        try { layer.getMaplibreMap().setStyle(recolorStyle(JSON.parse(JSON.stringify(st)), Q)); } catch (_) {}
      });
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
      m.on('unload', () => obs.disconnect());
    }).catch(e => { if (el.querySelector('.leaflet-gl-layer,.maplibregl-canvas')) return; if (NATIVE) why('map style download failed (' + (e && e.message || e) + ')'); el.classList.remove('tk-vector'); rasterBase(m, el); });
  } else rasterBase(m, el);
  addWorld(m);
  return m;
}
/* route: a dark casing for contrast, then the route coloured by your speed (relative to your own average) */
let pieces = [], casings = [], builtN = 0, builtAt = 0, lastBin = null, routeCol = null;
function routeLayers() {
  routeCol = { s: ACC.lo, m: ACC.a, f: ACC.hi };   // accent colour: slower, steady and faster stretches of your route
  pieces = []; casings = []; builtN = 0; builtAt = 0; lastBin = null;
  routeGlow = routeLine = null;
  meMarker = L.marker([0, 0], { icon: L.divIcon({ className: 'tk-me', html: '<s></s><i></i><b></b>', iconSize: [26, 26] }), interactive: false, keyboard: false });
}
const segments = act => { const out = []; let cur = []; const br = new Set(act.brk || []); act.pts.forEach((p, i) => { if (br.has(i) && cur.length) { out.push(cur); cur = []; } cur.push([p[0], p[1]]); }); if (cur.length) out.push(cur); return out; };
function binAt(P, i, avg) {
  const j = Math.max(0, i - 2), dt = (P[i][2] - P[j][2]) / 1000; if (dt <= 0) return 'm';
  let d = 0; for (let k = j + 1; k <= i; k++) d += hav(P[k - 1], P[k]);
  const v = Math.min(d / dt, 30); return v < avg * 0.9 ? 's' : v > avg * 1.1 ? 'f' : 'm';
}
function appendRoute() {
  const P = A.pts, br = new Set(A.brk || []), avg = A.dist > 60 ? A.dist / Math.max(1, movingMs() / 1000) : 0;
  const dk = !!(map && map._container && map._container.classList.contains('tk-dark'));
  const cas = { color: dk ? '#05060c' : '#ffffff', weight: 11, opacity: dk ? 0.7 : 0.9, lineCap: 'round', lineJoin: 'round', interactive: false };
  for (let i = Math.max(1, builtN); i < P.length; i++) {
    const a = [P[i - 1][0], P[i - 1][1]], b = [P[i][0], P[i][1]];
    if (br.has(i)) { lastBin = null; casings.push(null); continue; }
    if (!casings.length || casings[casings.length - 1] == null) { casings.push(L.polyline([a, b], cas).addTo(map)); pieces.forEach(x => x.bringToFront && x.bringToFront()); }
    else casings[casings.length - 1].addLatLng(b);
    const bin = avg ? binAt(P, i, avg) : 'm';
    if (bin !== lastBin) { pieces.push(L.polyline([a, b], { color: routeCol[bin], weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(map)); lastBin = bin; }
    else pieces[pieces.length - 1].addLatLng(b);
  }
  builtN = P.length;
}
function rebuildRoute() { pieces.concat(casings).forEach(x => { try { x && x.remove(); } catch (_) {} }); pieces = []; casings = []; builtN = 0; lastBin = null; builtAt = nowMs(); appendRoute(); }
function drawRoute(live, full) {
  if (!map || !A) return;
  if (full || builtN > A.pts.length || nowMs() - builtAt > 60000) rebuildRoute(); else appendRoute();
  const last = A.pts[A.pts.length - 1], first = A.pts[0];
  if (first && !startMarker) startMarker = L.circleMarker([first[0], first[1]], { radius: 7, color: '#fff', weight: 3, fillColor: ACC.a, fillOpacity: 1 }).addTo(map);
  const here = gpsFix ? [gpsFix.lat, gpsFix.lon] : last ? [last[0], last[1]] : null;
  if (!here) return;
  meMarker.setLatLng(here); if (!map.hasLayer(meMarker)) meMarker.addTo(map);
  /* heading arrow from your last few metres of movement */
  const P = A.pts; let k = P.length - 1; while (k > 0 && hav(P[k], P[P.length - 1]) < 8) k--;
  const me = meMarker.getElement && meMarker.getElement();
  if (me && k >= 0 && P.length > 1 && k < P.length - 1) { const a = P[k], b = P[P.length - 1], hd = Math.atan2((b[1] - a[1]) * Math.cos(b[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI; me.style.setProperty('--hd', hd.toFixed(0) + 'deg'); me.classList.toggle('mv', A.state === 'rec'); }
  if (follow && (ui === 'setup' || page === 1)) { if (live) map.panTo(here, { animate: true, duration: 1, easeLinearity: 1 }); else map.setView(here, Math.max(map.getZoom(), followZoom()), { animate: false }); }
}
function centerOn(ll) {
  if (!map) return;
  if (!map.hasLayer(meMarker)) meMarker.addTo(map);
  meMarker.setLatLng(ll);
  if (follow) map.setView(ll, Math.max(map.getZoom(), followZoom()), { animate: true });
}

/* ---------- UI shell ---------- */
function shell(html) {
  applyAccent();
  let el = $('#trk');
  if (!el) { el = document.createElement('div'); el.id = 'trk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
  el.hidden = false; el.classList.remove('tk-rec'); el.innerHTML = html;
  document.body.classList.add('tk-open');
  return el;
}
function destroyMap() { if (map) { try { map.remove(); } catch (_) {} } map = null; routeLine = routeGlow = meMarker = startMarker = null; pieces = []; casings = []; builtN = 0; lastBin = null; }

async function closeAll() {
  if (A && A.state !== 'done') { minimize(); return; }
  destroyMap(); await stopPreview(); await stopTracking(); clearInterval(tickIv); tickIv = 0;
  const el = $('#trk'); if (el) el.hidden = true; document.body.classList.remove('tk-open'); ui = null;
  try { AWAKE() && (await AWAKE().allowSleep()); } catch (_) {}
  renderCard();
}
/* hide the recorder while an activity keeps recording; a pill brings it back */
function minimize() {
  destroyMap(); const el = $('#trk'); if (el) el.hidden = true; document.body.classList.remove('tk-open'); ui = null;
  try { AWAKE() && AWAKE().allowSleep(); } catch (_) {}
  pill(); renderCard();
}
function pill() {
  let p = $('#tk-pill');
  if (!A || A.state === 'done') { if (p) p.remove(); return; }
  if (!p) { p = document.createElement('button'); p.id = 'tk-pill'; p.onclick = () => openRecorder(); document.body.appendChild(p); }
  p.innerHTML = `<i class="${A.state === 'rec' ? 'on' : ''}"></i>${TYPES[A.type].n} · ${fmtD(A.dist)} ${UL()} · ${fmtT(movingMs())}`;
}

/* ---------- screens ---------- */
/* Two screens share #trk: the pre-start screen (map + setup panel) and Performance Mode (swipe between
   dashboard, full map and live analytics). Both are built once and then updated in place, so the map
   is never torn down mid-activity and transitions stay smooth. */
function render() { if (ui === 'setup') renderSetupPanel(); else if (ui === 'rec') updatePerf(); }
function renderRecorder() { if (A && A.state !== 'done') { ui = 'rec'; renderPerf(); } else { ui = 'setup'; renderSetup(); } }

const CTL = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.53.85l10.2-6.4a1 1 0 0 0 0-1.7L9.53 4.75A1 1 0 0 0 8 5.6z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.3"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.3"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.4"/></svg>',
  flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4.5M6 4.5h10.2l-1.9 3.75 1.9 3.75H6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const IC = {
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  hist: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  center: '<svg viewBox="0 0 24 24"><path d="M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M12 3l6 9h-4v9h-4v-9H6z"/></svg>'
};
const sigHTML = () => '<span class="tk-sig" id="tksig"><span class="bars"><i></i><i></i><i></i><i></i></span><span class="tx"></span></span>';

/* ---------- settings: modes, goals and the dashboard layout ---------- */
const MODES = { quick: 'Quick start', goal: 'Goal', explore: 'Explore' };
const GOAL_STEP = { dist: 0.5, time: 5, pace: 5, speed: 0.5 };
const goalDefaults = () => ({ kind: 'dist', dist: settings.unit === 'mi' ? 3 : 5, time: 30, pace: settings.unit === 'mi' ? 540 : 335, speed: settings.unit === 'mi' ? 14 : 22 });
const goalKinds = type => (TYPES[type].pace ? ['dist', 'time', 'pace'] : ['dist', 'time', 'speed']);
const goalKindName = k => ({ dist: 'Distance', time: 'Time', pace: 'Pace', speed: 'Speed' })[k];
function goalLabel(g, type) {
  const k = goalKinds(type).includes(g.kind) ? g.kind : 'dist';
  if (k === 'dist') return [(+g.dist).toFixed(g.dist % 1 ? 1 : 0), UL()];
  if (k === 'time') return [g.time >= 60 ? `${Math.floor(g.time / 60)}:${String(g.time % 60).padStart(2, '0')}` : String(g.time), g.time >= 60 ? 'hr' : 'min'];
  if (k === 'pace') return [`${Math.floor(g.pace / 60)}:${String(g.pace % 60).padStart(2, '0')}`, `/${UL()}`];
  return [(+g.speed).toFixed(1), settings.unit === 'mi' ? 'mph' : 'km/h'];
}
/* goal frozen at start in absolute units (metres, ms, metres per second) */
function goalAbs(g, type) {
  const k = goalKinds(type).includes(g.kind) ? g.kind : 'dist';
  if (k === 'dist') return { kind: k, m: g.dist * UM() };
  if (k === 'time') return { kind: k, ms: g.time * 60000 };
  if (k === 'pace') return { kind: k, mps: UM() / g.pace };
  return { kind: k, mps: g.speed * UM() / 3600 };
}

/* ---------- live metrics (all from recorded GPS data) ---------- */
const weightKg = () => { try { const lb = D().weightLb ? +D().weightLb() : 0; return lb >= 70 && lb <= 700 ? lb * 0.4536 : 0; } catch (_) { return 0; } };
function caloriesFor(type, dist, ms) {
  const kg = weightKg(); if (!kg) return null;
  const km = dist / 1000, h = ms / 3600000;
  if (type === 'run') return km * kg * 1.036;        // running costs about 1 kcal per kg per km
  if (type === 'walk') return km * kg * 0.53;
  const kmh = h > 0 ? km / h : 0, met = kmh < 16 ? 4 : kmh < 19 ? 6.8 : kmh < 22.5 ? 8 : kmh < 25.7 ? 10 : 12;
  return met * kg * h;                                // cycling: Compendium of Physical Activities METs by speed
}
/* speed over the last 20 s of points, in metres per second (null until there's enough data) */
function curMps() {
  const P = A ? A.pts : []; if (!A || A.state !== 'rec' || P.length < 2) return null;
  const tEnd = P[P.length - 1][2]; if (nowMs() - tEnd > 15000) return 0;
  const br = new Set(A.brk || []); let i = P.length - 1, d = 0; while (i > 0 && !br.has(i) && tEnd - P[i - 1][2] <= 20000) { d += hav(P[i - 1], P[i]); i--; }
  const span = tEnd - P[i][2]; return span > 4000 && d > 5 ? d / (span / 1000) : null;
}
const rateFromMps = (type, v) => (v == null ? '–' : TYPES[type].pace ? (v < 0.4 ? '–:––' : paceStr(100000, v * 100)) : speedStr(100000, v * 100));
function maxMps() { const P = A.pts, br = new Set(A.brk || []); let best = 0; for (let i = 6; i < P.length; i += 2) { const dt = (P[i][2] - P[i - 6][2]) / 1000; if (dt < 6) continue; let d = 0, ok = true; for (let j = i - 5; j <= i; j++) { if (br.has(j)) { ok = false; break; } d += hav(P[j - 1], P[j]); } if (ok) best = Math.max(best, Math.min(d / dt, TYPES[A.type].maxSpeed)); } return best; }
function backToStart() { const s = A && A.pts[0]; const h = gpsFix || (A && A.pts.length ? { lat: A.pts[A.pts.length - 1][0], lon: A.pts[A.pts.length - 1][1] } : null); return s && h ? hav(s, [h.lat, h.lon]) : null; }
/* each metric returns [value, unit] */
const METRICS = {
  dist: { n: 'Distance', v: () => [fmtD(A.dist), UL()] },
  time: { n: 'Time', v: () => [fmtT(movingMs()), ''] },
  hr: { n: 'Heart rate', v: () => [A.hr && nowMs() - A.hrAt < 15000 ? String(Math.round(A.hr)) : '–', 'bpm'], ok: () => !!(A && A.hrAt) },
  elapsed: { n: 'Elapsed', v: () => [fmtT(elapsedMs()), ''] },
  avg: { n: t => (TYPES[t].pace ? 'Avg pace' : 'Avg speed'), v: () => [rateStr(A.type, movingMs(), A.dist), rateUnit(A.type)] },
  cur: { n: t => (TYPES[t].pace ? 'Pace' : 'Speed'), v: () => [rateFromMps(A.type, curMps()), rateUnit(A.type)] },
  split: { n: () => `This ${UL() === 'mi' ? 'mile' : 'km'}`, v: () => { const prev = A.splits.reduce((a, s) => a + s.ms, 0), d = A.dist - A.splits.length * UM(), ms = movingMs() - prev; return [d > 30 ? rateStr(A.type, ms, d) : '–', rateUnit(A.type)]; } },
  last: { n: 'Last split', v: () => { const s = A.splits[A.splits.length - 1]; return [s ? (TYPES[A.type].pace ? fmtT(s.ms) : speedStr(s.ms, UM())) : '–', s && !TYPES[A.type].pace ? rateUnit(A.type) : '']; } },
  elev: { n: 'Elev. gain', v: () => { const e = elevStr(A.gain).split(' '); return [e[0], e[1]]; } },
  cal: { n: 'Calories', v: () => { const c = A.indoor && !(A.dist > 0) ? null : caloriesFor(A.type, A.dist, movingMs()); return [c == null ? '–' : String(Math.round(c)), c == null ? '' : 'kcal']; }, ok: () => weightKg() > 0 },
  max: { n: 'Max speed', v: () => [speedStr(1000, maxMps()), settings.unit === 'mi' ? 'mph' : 'km/h'], only: ['bike'] },
  back: { n: 'Back to start', v: () => { const b = backToStart(); return [b == null ? '–' : fmtD(b), UL()]; } }
};
const metricName = (k, t) => { const n = METRICS[k].n; return typeof n === 'function' ? n(t) : n; };
const metricOK = (k, t) => METRICS[k] && (!METRICS[k].ok || METRICS[k].ok()) && (!METRICS[k].only || METRICS[k].only.includes(t));
const DASH_DEFAULT = { run: ['time', 'avg', 'cur', 'cal', 'elev', 'split'], walk: ['time', 'avg', 'cal', 'elev'], bike: ['time', 'cur', 'avg', 'elev', 'max', 'cal'] };
function dashFor(type, mode) {
  let k = ((settings.dash && settings.dash[type]) || DASH_DEFAULT[type]).filter(x => metricOK(x, type));
  if (!metricOK('cal', type)) { const alt = ['elev', 'split', 'elapsed', 'last'].find(x => !k.includes(x) && metricOK(x, type)); if (alt && k.length < 4) k.push(alt); }
  if (mode === 'explore' && !k.includes('back')) k = [...k.slice(0, 3), 'back', ...k.slice(3)];
  return k.slice(0, 6);
}

/* ---------- comparisons against your own history ---------- */
let CMP = null;   // { last: {name, cv}, best: {name, cv} }
function curveOf(r) {
  const P = r.pts || [], br = new Set(r.brk || []); let d = 0, t = 0; const c = [[0, 0]];
  for (let i = 1; i < P.length; i++) { if (br.has(i)) continue; const dt = P[i][2] - P[i - 1][2]; if (dt > 0 && dt < 30000) { d += hav(P[i - 1], P[i]); t += dt; c.push([d, t]); } }
  if (d < 100 || t <= 0) return null;
  const kd = r.dist ? r.dist / d : 1, kt = r.moving ? r.moving / t : 1;
  return { pts: c.map(p => [p[0] * kd, p[1] * kt]), dist: d * kd };
}
function timeAt(cv, m) {
  if (!cv || m > cv.dist) return null; const P = cv.pts; let lo = 0, hi = P.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (P[mid][0] < m) lo = mid; else hi = mid; }
  const a = P[lo], b = P[hi], f = b[0] > a[0] ? (m - a[0]) / (b[0] - a[0]) : 0; return a[1] + f * (b[1] - a[1]);
}
async function loadCompare(type) {
  CMP = null;
  try {
    const idx = (await index()).filter(a => a.type === type && a.dist >= 400 && a.moving > 0);
    if (!idx.length) return;
    const last = idx[0], best = idx.filter(a => a.dist >= UM()).sort((a, b) => a.moving / a.dist - b.moving / b.dist)[0];
    const out = {};
    const lr = await files.read(last.id); const lc = lr && curveOf(lr); if (lc) out.last = { name: last.name, cv: lc };
    if (best && best.id !== last.id) { const br = await files.read(best.id); const bc = br && curveOf(br); if (bc) out.best = { name: best.name, cv: bc }; }
    else if (best && out.last) out.lastIsBest = true;
    out.longest = Math.max(0, ...idx.map(a => a.dist || 0)); CMP = out;
  } catch (_) { CMP = null; }
}
const noun = t => ({ run: 'run', bike: 'ride', walk: 'walk' })[t];
function compareLine(which) {
  const c = CMP && CMP[which]; if (!A || !c || A.dist < 150) return null;
  const them = timeAt(c.cv, A.dist); if (them == null) return { done: true, txt: `Past your ${which === 'last' ? 'last' : 'fastest'} ${noun(A.type)}’s distance` };
  const diff = movingMs() - them, s = Math.round(Math.abs(diff) / 1000);
  if (s < 3) return { even: true, txt: `Level with your ${which === 'last' ? 'last' : 'fastest'} ${noun(A.type)}` };
  return { ahead: diff < 0, s, txt: `${fmtT(s * 1000)} ${diff < 0 ? 'ahead of' : 'behind'} your ${which === 'last' ? 'last' : 'fastest'} ${noun(A.type)}${which === 'last' && CMP.lastIsBest ? ' (your fastest)' : ''}` };
}

/* ---------- goal progress ---------- */
function goalState() {
  const g = A && A.goal; if (!g) return null;
  if (g.kind === 'dist') { const p = Math.min(1, A.dist / g.m); return { p, done: A.dist >= g.m, txt: `${fmtD(A.dist)} of ${fmtD(g.m)} ${UL()}`, left: g.m > A.dist ? `${fmtD(g.m - A.dist)} ${UL()} to go` : 'Goal reached' }; }
  if (g.kind === 'time') { const m = movingMs(), p = Math.min(1, m / g.ms); return { p, done: m >= g.ms, txt: `${fmtT(m)} of ${fmtT(g.ms)}`, left: g.ms > m ? `${fmtT(g.ms - m)} to go` : 'Goal reached' }; }
  const v = A.dist > 50 ? A.dist / (movingMs() / 1000) : 0, p = v ? Math.min(1, v / g.mps) : 0;
  const tgt = rateFromMps(A.type, g.mps) + ' ' + rateUnit(A.type);
  if (!v) return { p: 0, pace: true, txt: `Target ${tgt}`, left: 'Holding target shows here' };
  const on = v >= g.mps;
  if (TYPES[A.type].pace) { const ds = Math.round(Math.abs(UM() / v - UM() / g.mps)); return { p, pace: true, on, txt: `Target ${tgt}`, left: ds < 2 ? 'Right on target' : `${ds}s ${on ? 'faster' : 'slower'} than target` }; }
  const dv = Math.abs(v - g.mps) * 3600 / UM(); return { p, pace: true, on, txt: `Target ${tgt}`, left: dv < 0.1 ? 'Right on target' : `${dv.toFixed(1)} ${rateUnit(A.type)} ${on ? 'above' : 'below'} target` };
}
function goalCheck() {
  const g = goalState(); if (!g || g.pace || !A) return;
  A.gmarks = A.gmarks || {};
  if (g.p >= 0.5 && !A.gmarks.half && !g.done) { A.gmarks.half = 1; haptic('medium'); say(`Halfway. ${g.left}.`); }
  if (g.done && !A.gmarks.done) { A.gmarks.done = 1; haptic('success'); sound('up'); say('Goal complete. Great work.'); flashMsg('Goal reached', A.goal.kind === 'dist' ? `${fmtD(A.dist)} ${UL()}` : fmtT(movingMs())); }
}
function goalSpeech() { const g = goalState(); if (!g) return ''; if (g.pace) return g.left === 'Holding target shows here' ? '' : ` ${g.left}.`; return g.done ? '' : ` ${g.left}.`; }

/* ---------- pre-start screen ---------- */
function renderSetup() {
  const el = shell(`<div class="tk-map ps-map" id="tkmap"></div>
  <div class="tk-top ps-top"><button class="tk-x" data-close aria-label="Close">${IC.x}</button>${sigHTML()}<span class="sp"></span>
    <button class="tk-x" data-hist aria-label="Activity history">${IC.hist}</button><button class="tk-x" data-opts aria-label="Tracker settings">${IC.gear}</button></div>
  <button class="tk-recenter" data-recenter aria-label="Re-center on my position" hidden>${IC.center}</button>
  <div class="ps" id="psPanel"></div>`);
  el.classList.remove('tk-rec', 'pm-on');
  const here = gpsFix ? [gpsFix.lat, gpsFix.lon] : null;
  destroyMap(); map = indoorSel() ? null : mapInit($('#tkmap'), here);
  if (indoorSel()) { const m = $('#tkmap'); m.classList.add('rx-inmap'); m.innerHTML = '<span>Indoor · no GPS needed</span>'; const sg = $('#tksig'); if (sg) sg.hidden = true; }
  if (map) { routeLayers(); map.on('dragstart', () => { follow = false; const b = el.querySelector('[data-recenter]'); if (b) b.hidden = false; }); if (here) centerOn(here); }
  const q = s => el.querySelector(s);
  q('[data-close]').onclick = closeAll;
  q('[data-hist]').onclick = () => openHistory();
  q('[data-opts]').onclick = () => openOptions();
  q('[data-recenter]').onclick = e => { follow = true; e.currentTarget.hidden = true; if (gpsFix && map) map.setView([gpsFix.lat, gpsFix.lon], Math.max(map.getZoom(), followZoom()), { animate: true }); };
  renderSetupPanel(); updateSignal();
}
function renderSetupPanel() {
  const p = $('#psPanel'); if (!p) return;
  const type = settings.type, mode = settings.mode || 'quick', g = settings.goal = { ...goalDefaults(), ...(settings.goal || {}) };
  if (!goalKinds(type).includes(g.kind)) g.kind = g.kind === 'pace' ? 'speed' : g.kind === 'speed' ? 'pace' : 'dist';
  const ti = Object.keys(TYPES).indexOf(type), mi = Object.keys(MODES).indexOf(mode);
  const [gv, gu] = goalLabel(g, type);
  const detail = mode === 'goal'
    ? `<div class="ps-gk" role="radiogroup" aria-label="Goal type">${goalKinds(type).map(k => `<button role="radio" data-gk="${k}" aria-pressed="${g.kind === k}">${goalKindName(k)}</button>`).join('')}</div>
       <div class="ps-step"><button data-gs="-1" aria-label="Less">−</button><div class="ps-gv" aria-live="polite"><b>${gv}</b><span>${gu}</span></div><button data-gs="1" aria-label="More">+</button></div>`
    : mode === 'explore'
      ? `<p class="ps-note">Map first, with live distance back to your start. No targets, just go.</p>`
      : `<p class="ps-note">Press start and go.<br>Auto-pause ${settings.autoPause ? 'on' : 'off'} · ${settings.unit === 'mi' ? 'Miles' : 'Km'}</p>`;
  p.innerHTML = `<div class="ps-type" role="radiogroup" aria-label="Activity type" style="--i:${ti}"><i class="ind" aria-hidden="true"></i>${Object.keys(TYPES).map(k => `<button role="radio" data-type="${k}" aria-pressed="${type === k}">${ICON[k]}<span>${TYPES[k].n}</span></button>`).join('')}</div>
    <div class="ps-modes" role="tablist" aria-label="Session" style="--i:${mi}">${Object.keys(MODES).map(k => `<button role="tab" data-mode="${k}" aria-selected="${mode === k}">${MODES[k]}</button>`).join('')}<i class="ind" aria-hidden="true"></i></div>
    <div class="ps-detail">${detail}</div>
    <div class="ps-go"><button class="ps-start rc-start" data-start aria-label="Start ${TYPES[type].n.toLowerCase()}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg><b>Start ${TYPES[type].verb.toLowerCase()}</b><small hidden>${mode === 'goal' ? `${gv} ${gu} goal` : TYPES[type].n}</small></button></div>`;
  p.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { if (settings.type === b.dataset.type) return; settings.type = b.dataset.type; saveSettings(); haptic('light'); renderSetupPanel(); });
  p.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { if (settings.mode === b.dataset.mode) return; settings.mode = b.dataset.mode; saveSettings(); haptic('light'); renderSetupPanel(); });
  p.querySelectorAll('[data-gk]').forEach(b => b.onclick = () => { settings.goal.kind = b.dataset.gk; saveSettings(); haptic('light'); renderSetupPanel(); });
  p.querySelectorAll('[data-gs]').forEach(b => {
    let iv = 0, to = 0; const step = () => {
      const G = settings.goal, k = G.kind, d = +b.dataset.gs * GOAL_STEP[k];
      if (k === 'dist') G.dist = Math.min(200, Math.max(0.5, Math.round((G.dist + d) * 10) / 10));
      else if (k === 'time') G.time = Math.min(600, Math.max(5, G.time + d));
      else if (k === 'pace') G.pace = Math.min(1800, Math.max(150, G.pace - d));   // + means faster
      else G.speed = Math.min(60, Math.max(2, Math.round((G.speed + d) * 10) / 10));
      const [v, u] = goalLabel(G, settings.type); const gv2 = p.querySelector('.ps-gv'); if (gv2) gv2.innerHTML = `<b>${v}</b><span>${u}</span>`;
      const sm = p.querySelector('.ps-start small'); if (sm) sm.textContent = `${v} ${u} goal`; haptic('light');
    };
    const stop = () => { clearTimeout(to); clearInterval(iv); saveSettings(); };
    b.onpointerdown = e => { e.preventDefault(); step(); to = setTimeout(() => { iv = setInterval(step, 110); }, 420); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
  });
  p.querySelector('[data-start]').onclick = countdown;
}

/* tracker options: units, auto-pause, voice, dashboard */
function openOptions() {
  const d = document.createElement('div'); d.className = 'tk-confirm pm-sheetwrap';
  const draw = () => {
    d.innerHTML = `<div class="pm-sheet" role="dialog" aria-modal="true" aria-label="Run settings"><i class="grab" aria-hidden="true"></i>
      <h3>Settings</h3>
      <div class="pm-row"><span>Units</span><div class="pm-seg"><button data-u="mi" aria-pressed="${settings.unit === 'mi'}">Miles</button><button data-u="km" aria-pressed="${settings.unit === 'km'}">Km</button></div></div>
      <label class="pm-row"><span>Auto-pause<small>Pauses when you stop moving</small></span><input type="checkbox" class="pm-tg" data-k="autoPause" ${settings.autoPause ? 'checked' : ''}></label>
      ${WATCH() ? `<label class="pm-row"><span>Apple Watch<small>Heart rate and controls on your wrist</small></span><input type="checkbox" class="pm-tg" data-k="watch" ${settings.watch !== false ? 'checked' : ''}></label>` : ''}
      <button class="tk-btn p" data-done>Done</button></div>`;
    d.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { settings.unit = b.dataset.u; saveSettings(); haptic('light'); draw(); render(); renderCard(); });
    d.querySelectorAll('[data-k]').forEach(b => b.onchange = () => { settings[b.dataset.k] = b.checked; saveSettings(); haptic('light'); render(); renderCard(); });
    d.querySelector('[data-done]').onclick = () => d.remove();
  };
  d.onclick = e => { if (e.target === d) d.remove(); };
  draw(); document.body.appendChild(d);
}

/* no countdown: Start begins recording straight away */
function countdown() {
  const el = $('#trk'); if (!el || A) return;
  startActivity();
}

/* ---------- DIALED Live: the Dial, two views, hold-to-finish ---------- */
let page = 0, locked = false, lview = 'data', splitMkN = 0, splitMks = [], insightAt = 0;
const LIVE_DEFAULT = { run: { c: 'dist', r: ['cur', 'time', 'avg'] }, walk: { c: 'time', r: ['dist', 'cur', 'cal'] }, bike: { c: 'cur', r: ['dist', 'time', 'elev'] } };
function liveCfg(t) {
  const d = LIVE_DEFAULT[t], s = (settings.live && settings.live[t]) || {};
  const c = metricOK(s.c, t) ? s.c : d.c;
  let r = (Array.isArray(s.r) && s.r.length === 3 ? s.r : d.r).map((k, i) => (metricOK(k, t) ? k : d.r[i]));
  r = r.map(k => (metricOK(k, t) ? k : ['elev', 'elapsed', 'last', 'avg'].find(x => metricOK(x, t) && !r.includes(x) && x !== c)));
  return { c, r };
}
const DIAL_N = 60, DIAL_SPAN = 300;
function dialSVG() {
  let t = '';
  for (let i = 0; i < DIAL_N; i++) {
    const a = (-DIAL_SPAN / 2 + DIAL_SPAN * i / (DIAL_N - 1)) * Math.PI / 180, maj = i % 5 === 0;
    const r1 = 140, r2 = maj ? 118 : 126, x1 = 150 + r1 * Math.sin(a), y1 = 150 - r1 * Math.cos(a), x2 = 150 + r2 * Math.sin(a), y2 = 150 - r2 * Math.cos(a);
    t += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${maj ? 'mj' : ''}"/>`;
  }
  return `<svg class="dl-dial" viewBox="0 0 300 300" aria-hidden="true">${t}</svg>`;
}
/* the four smaller live numbers: honest about what's available (no heart rate shown without a sensor) */
function rxSecKeys() {
  if (A.indoor) return ['cal', 'hr'].filter(k => metricOK(k, A.type));
  const out = ['cur', 'cal', 'elev', 'hr'].filter(k => metricOK(k, A.type));
  for (const k of ['elapsed', 'last', 'max']) { if (out.length >= 4) break; if (metricOK(k, A.type) && !out.includes(k)) out.push(k); }
  return out.slice(0, 4);
}
function renderPerf() {
  const cfg = liveCfg(A.type);
  const el = shell(`<div class="pm dl v-${lview}">
    <div class="dl-map"><div class="pm-rt" id="pmRt" aria-hidden="true"></div><div class="tk-map pm-map" id="tkmap"></div>
      <button class="tk-recenter pm-rc" data-recenter aria-label="Re-center on my position" hidden>${IC.center}</button></div>
    <div class="dl-top"><button class="dl-ic" data-close aria-label="Minimize">${IC.down}</button><span class="dl-st" id="pmState"></span><span class="dl-hr" id="dlHr" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z"/></svg><b></b></span><span class="sp"></span>${sigHTML()}${A.indoor ? '' : `<button class="dl-mx" data-tostats aria-label="Close map, back to stats">${IC.x}<span>Close map</span></button>`}</div>
    ${A.indoor ? '' : `<div class="dl-seg" role="tablist" aria-label="View"><button role="tab" data-seg="data" aria-selected="${lview === 'data'}">Stats</button><button role="tab" data-seg="map" aria-selected="${lview === 'map'}">Map</button><i aria-hidden="true"></i></div>`}
    <div class="dl-data rx-data">
      <div class="rx-hero" id="rxHero">
        <span class="rx-lbl" id="dlCl">${A.indoor ? 'Time' : 'Distance'}</span>
        <b class="rx-num" id="dlCv">${A.indoor ? '0:00' : '0.00'}</b>
        <span class="rx-unit" id="rxU">${A.indoor ? 'Indoor ' + TYPES[A.type].n.toLowerCase() : settings.unit === 'mi' ? 'Miles' : 'Kilometres'}</span>
        <div class="rx-prog" aria-hidden="true"><i id="rxPb"></i></div>
        <span class="rx-plbl" id="dlDl"></span>
      </div>
      <div class="rx-pri">
        <div><span class="rx-k">${A.indoor ? 'Distance' : 'Time'}</span><b id="rxP1">${A.indoor ? '–' : '0:00'}</b><small id="rxP1u">${A.indoor ? 'add at the end' : ''}</small></div>
        <div><span class="rx-k">${A.indoor ? 'Elapsed' : TYPES[A.type].pace ? 'Avg pace' : 'Avg speed'}</span><b id="rxP2">–</b><small id="rxP2u"></small></div>
      </div>
      <div class="rx-sec" id="pmGrid">${rxSecKeys().map(k => `<div class="pm-m" data-mk="${k}"><span class="l">${metricName(k, A.type)}</span><b><span class="v">–</span><small class="u"></small></b></div>`).join('')}</div>
      <div class="dl-ins" id="dlIns" aria-live="polite"></div>
    </div>
    <div class="dl-sheet">
      <button class="dl-grab" aria-label="Switch between map and stats"><i></i></button>
      <div class="dl-bar"><div><b id="tkDist">0.00</b><span>${UL()}</span></div><div><b id="dlBt">0:00</b><span>Time</span></div><div><b id="dlBp">–</b><span>${TYPES[A.type].pace ? 'Pace' : 'Speed'}</span></div></div>
      <div class="dl-ctl" id="pmCtl"></div>
    </div>
    <div class="pm-lock" id="pmLock" hidden><div class="pm-lk"><span class="ring" aria-hidden="true"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/></svg></span>${IC.lock}</div><b>Screen locked</b><small>Press and hold to unlock</small></div>
  </div>`);
  el.classList.add('tk-rec', 'pm-on');
  requestAnimationFrame(() => el.classList.add('pm-in'));
  const q = s => el.querySelector(s);
  q('.pm').style.setProperty('--p', lview === 'map' ? '1' : '0');
  const here = gpsFix ? [gpsFix.lat, gpsFix.lon] : A.pts.length ? A.pts[A.pts.length - 1].slice(0, 2) : null;
  destroyMap(); splitMkN = 0; splitMks = []; map = A.indoor ? null : mapInit($('#tkmap'), here, true);
  if (map) { routeLayers(); map.on('dragstart', () => { follow = false; const b = q('[data-recenter]'); if (b) b.hidden = false; }); if (A.pts.length) drawRoute(false, true); else if (here) centerOn(here); }
  q('[data-close]').onclick = closeAll;
  q('[data-recenter]').onclick = e => { follow = true; e.currentTarget.hidden = true; const h = gpsFix ? [gpsFix.lat, gpsFix.lon] : A.pts.length ? A.pts[A.pts.length - 1] : null; if (h && map) map.setView([h[0], h[1]], Math.max(map.getZoom(), followZoom()), { animate: true }); };
  q('.dl-map').addEventListener('click', e => { if (lview === 'data' && !e.target.closest('button') && !swiped()) setView('map'); });
  if (A.indoor) { lview = 'data'; q('.pm').classList.add('rx-indoor'); const sg = q('#tksig'); if (sg) sg.hidden = true; }
  const gb = q('.dl-grab'); if (gb) gb.onclick = () => { if (!swiped()) setView(lview === 'map' ? 'data' : 'map'); };
  el.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => setView(b.dataset.seg));
  /* a big, always-on-top way off the full-screen map (never get stuck there) */
  const mx = q('[data-tostats]'); if (mx) mx.onclick = e => { e.stopPropagation(); setView('data'); };
  /* on the map, tapping the stats strip at the bottom also takes you back to the full stats */
  const bar = q('.dl-bar'); if (bar) { bar.style.cursor = 'pointer'; bar.onclick = () => { if (lview === 'map' && !swiped() && !locked) setView('data'); }; }
  if (!A.indoor) bindSwipe(q('.pm'));
  ctlState = ''; updatePerf(); updateSignal();
  setTimeout(() => { try { map && map.invalidateSize(); } catch (_) {} }, 80);
}
/* drag the stats down to open the map; drag the bottom bar up to bring the stats back.
   The screen follows your finger and settles on whichever view you let go closer to. */
let swipeAt = 0;
const swiped = () => nowMs() - swipeAt < 350;
function bindSwipe(pmEl) {
  if (!pmEl) return;
  let st = null;
  const travel = () => Math.max(200, pmEl.clientHeight - (pmEl._top0 || 220));
  const setP = p => { pmEl.style.setProperty('--p', p.toFixed(4)); };
  let mapRaf = 0; const kickMap = () => { if (mapRaf) return; mapRaf = requestAnimationFrame(() => { mapRaf = 0; try { map && map.invalidateSize({ pan: false }); } catch (_) {} }); };
  pmEl.addEventListener('pointerdown', e => {
    if (locked || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const t = e.target;
    const ok = lview === 'map' ? !!t.closest('.dl-sheet') : !!(t.closest('.dl-data') || t.closest('.dl-map') || t.closest('.dl-sheet'));
    if (!ok || t.closest('.dl-pick')) return;
    if (lview === 'data' && !pmEl._top0) pmEl._top0 = pmEl.querySelector('.dl-map').getBoundingClientRect().height;
    st = { id: e.pointerId, x: e.clientX, y: e.clientY, t: nowMs(), p0: lview === 'map' ? 1 : 0, drag: false, p: lview === 'map' ? 1 : 0, ly: e.clientY, lt: nowMs(), v: 0 };
  });
  pmEl.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.drag) {
      if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx)) { if (Math.abs(dx) > 14) st = null; return; }
      st.drag = true; pmEl.classList.add('dl-drag'); try { pmEl.setPointerCapture(e.pointerId); } catch (_) {}
    }
    e.preventDefault();
    const now = nowMs(); if (now > st.lt) { st.v = 0.7 * st.v + 0.3 * ((e.clientY - st.ly) / (now - st.lt)); st.ly = e.clientY; st.lt = now; }
    let p = st.p0 + dy / travel();
    if (p < 0) p = p / 3; if (p > 1) p = 1 + (p - 1) / 3;      // a little give past the ends
    st.p = p; setP(Math.max(-0.08, Math.min(1.08, p))); kickMap();
  });
  const end = e => {
    if (!st || (e && e.pointerId !== st.id)) return;
    const s0 = st; st = null; if (!s0.drag) return;
    swipeAt = nowMs(); pmEl.classList.remove('dl-drag');
    const toMap = s0.p0 === 0 ? (s0.p > 0.22 || s0.v > 0.45) : !(s0.p < 0.78 || s0.v < -0.45);
    setView(toMap ? 'map' : 'data', true);
  };
  pmEl.addEventListener('pointerup', end); pmEl.addEventListener('pointercancel', end);
  /* on the map: a swipe in from the left edge (like iOS Back) returns to the stats */
  let edge = null;
  pmEl.addEventListener('pointerdown', e => { if (lview === 'map' && !locked && e.clientX < 28) { edge = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.stopPropagation(); } }, true);
  pmEl.addEventListener('pointermove', e => { if (!edge || e.pointerId !== edge.id) return; e.stopPropagation(); e.preventDefault();
    if (e.clientX - edge.x > 56 && Math.abs(e.clientY - edge.y) < 90) { edge = null; swipeAt = nowMs(); setView('data'); } }, true);
  const edgeEnd = e => { if (edge && e.pointerId === edge.id) edge = null; };
  pmEl.addEventListener('pointerup', edgeEnd, true); pmEl.addEventListener('pointercancel', edgeEnd, true);
}
function setView(v, fromSwipe) {
  const pmEl = $('#trk .pm.dl'); if (!pmEl) return;
  pmEl.style.setProperty('--p', v === 'map' ? '1' : '0');
  if (v === lview) return; lview = v; haptic('light');
  pmEl.classList.toggle('v-map', v === 'map'); pmEl.classList.toggle('v-data', v === 'data');
  pmEl.querySelectorAll('[data-seg]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.seg === v)));
  ctlState = ''; updatePerf();
  const t0 = nowMs(); const step = () => { try { map && map.invalidateSize({ pan: false }); } catch (_) {} if (nowMs() - t0 < 520) requestAnimationFrame(step); else { try { const h = A && A.pts.length ? A.pts[A.pts.length - 1] : gpsFix ? [gpsFix.lat, gpsFix.lon] : null; if (follow && h && map) map.setView([h[0], h[1]], map.getZoom(), { animate: true }); } catch (_) {} } };
  requestAnimationFrame(step);
}
function setPage() {}
function buildDash() { tick(); }
/* tap any number to swap what it shows; saved per activity type */
function pickMetric(slot) {
  if (!A) return; const t = A.type, cfg = liveCfg(t), cur = slot === 'c' ? cfg.c : cfg.r[+slot];
  const keys = ['dist', 'time', 'cur', 'avg', 'split', 'last', 'elev', 'cal', 'elapsed', 'max', 'hr', 'back'].filter(k => metricOK(k, t));
  const d = document.createElement('div'); d.className = 'tk-confirm pm-sheetwrap';
  d.innerHTML = `<div class="pm-sheet" role="dialog" aria-modal="true" aria-label="Choose a number"><i class="grab" aria-hidden="true"></i><h3>${slot === 'c' ? 'Main number' : 'Show here'}</h3>
    <div class="dl-pick">${keys.map(k => `<button data-k="${k}" aria-pressed="${k === cur}"><span>${metricName(k, t)}</span>${k === cur ? '<i aria-hidden="true"></i>' : ''}</button>`).join('')}</div></div>`;
  d.onclick = e => { if (e.target === d) return d.remove(); const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k; settings.live = settings.live || {}; const c = liveCfg(t);
    if (slot === 'c') { if (c.r.includes(k)) c.r[c.r.indexOf(k)] = c.c; c.c = k; } else { const i = +slot; if (k === c.c) c.c = c.r[i]; else if (c.r.includes(k)) c.r[c.r.indexOf(k)] = c.r[i]; c.r[i] = k; }
    settings.live[t] = c; saveSettings(); haptic('light'); d.remove(); renderPerf(); };
  document.body.appendChild(d);
}
function ctlHTML() {
  const vb = `<button class="dl-ic big" data-view aria-label="${lview === 'data' ? 'Show map' : 'Show stats'}">${lview === 'data' ? '<svg viewBox="0 0 24 24"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Zm0 0v14m6-12v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4.6 16.5a8.5 8.5 0 1 1 14.8 0"/><path d="M12 13l4-4"/></svg>'}</button>`;
  const lk = `<button class="dl-ic big" data-lock aria-label="Lock screen">${IC.lock}</button>`;
  if (A.state === 'pause') return `<button class="dl-b go" data-resume>${CTL.play}<span>Resume</span></button><button class="dl-b fin" data-finish aria-label="Press and hold to finish"><i class="fill" aria-hidden="true"></i>${CTL.flag}<span>Hold to finish</span></button>`;
  return `${A.indoor ? '<span class="dl-ic big rx-gap" aria-hidden="true"></span>' : vb}<button class="dl-b pause" data-pause>${CTL.pause}<span>Pause</span></button>${lk}`;
}
/* finish needs a deliberate 0.8 s hold, so a bump in a pocket never ends a run */
function holdToFinish(btn) {
  let t0 = 0, raf = 0, done = false; const lbl = btn.querySelector('span');
  const reset = () => { cancelAnimationFrame(raf); if (!done) { btn.style.setProperty('--p', 0); if (t0 && nowMs() - t0 < 250) { lbl.textContent = 'Keep holding'; setTimeout(() => { if (lbl.isConnected) lbl.textContent = 'Hold to finish'; }, 1400); } } t0 = 0; };
  const loop = () => { const p = Math.min(1, (nowMs() - t0) / 800); btn.style.setProperty('--p', p.toFixed(3)); if (p >= 1) { done = true; haptic('success'); finishActivity(); return; } raf = requestAnimationFrame(loop); };
  btn.onpointerdown = e => { e.preventDefault(); if (done) return; t0 = nowMs(); haptic('light'); loop(); };
  btn.onpointerup = btn.onpointerleave = btn.onpointercancel = reset;
  btn.oncontextmenu = e => e.preventDefault();
  btn.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); confirmBox(`Finish your ${noun(A.type)}?`, 'It saves to your history.', 'Finish', finishActivity, false, 'Keep going'); } };
}
let ctlState = '';
let rtAt = 0;
function drawRt(force) { const h = $('#pmRt'); if (!h || !A) return; if (!force && nowMs() - rtAt < 3000) return; rtAt = nowMs(); const pv = preview(A.pts); h.innerHTML = pv.length > 1 ? routeSVG(pv, 358, 150) + '<i class="me"></i>' : ''; }
function updatePerf() {
  if (!A || ui !== 'rec') return;
  drawRt();
  const el = $('#trk'); if (!el || !el.querySelector('.pm.dl')) { renderPerf(); return; }
  const s = $('#pmState'); if (s) { s.innerHTML = '<i></i>' + (A.state === 'auto' ? 'Auto-paused' : A.state === 'pause' ? 'Paused' : (A.indoor ? 'Indoor' : A.type === 'bike' ? 'Ride' : TYPES[A.type].n)); s.className = 'dl-st ' + (A.state === 'rec' ? 'rec' : A.state === 'auto' ? 'warn' : 'off'); }
  el.classList.toggle('pm-paused', A.state !== 'rec');
  const key = A.state + lview;
  if (key !== ctlState) {
    ctlState = key; const c = $('#pmCtl'); c.innerHTML = ctlHTML(); c.className = 'dl-ctl ' + (A.state === 'pause' ? 'dl-two' : 'dl-three');
    const q = x => c.querySelector(x);
    if (q('[data-pause]')) q('[data-pause]').onclick = pauseActivity;
    if (q('[data-resume]')) q('[data-resume]').onclick = resumeActivity;
    if (q('[data-finish]')) holdToFinish(q('[data-finish]'));
    if (q('[data-lock]')) q('[data-lock]').onclick = lockScreen;
    if (q('[data-view]')) q('[data-view]').onclick = () => setView(lview === 'data' ? 'map' : 'data');
  }
  tick();
}
function flashMsg(t, v) {
  const host = $('#trk .pm') || $('#trk'); if (!host) return;
  const f = document.createElement('div'); f.className = 'tk-flash'; f.innerHTML = `<span>${esc(t)}</span><b>${esc(v)}</b>`;
  host.appendChild(f); setTimeout(() => f.classList.add('out'), 3000); setTimeout(() => f.remove(), 3600);
}

/* screen lock: blocks touches until you press and hold */
function lockScreen() {
  const L = $('#pmLock'); if (!L) return; locked = true; L.hidden = false; haptic('medium'); const pmEl = $('#trk .pm'); if (pmEl) pmEl.classList.add('locked');
  let t0 = 0, raf = 0; const ring = L.querySelector('.ring');
  const reset = () => { cancelAnimationFrame(raf); t0 = 0; ring.style.setProperty('--p', 0); };
  const loop = () => { const p = Math.min(1, (nowMs() - t0) / 900); ring.style.setProperty('--p', p); if (p >= 1) { locked = false; L.hidden = true; reset(); haptic('success'); const pmEl = $('#trk .pm'); if (pmEl) pmEl.classList.remove('locked'); return; } raf = requestAnimationFrame(loop); };
  L.onpointerdown = e => { e.preventDefault(); t0 = nowMs(); haptic('light'); loop(); };
  L.onpointerup = L.onpointerleave = L.onpointercancel = reset;
  L.oncontextmenu = e => e.preventDefault();
}

/* live analytics page */
let anaAt = 0;
function renderAnalytics(force) {
  const host = $('#pmAna'); if (!host || !A) return;
  if (!force && nowMs() - anaAt < 2500) return; anaAt = nowMs();
  const type = A.type, U = UL() === 'mi' ? 'Mile' : 'Km';
  const prev = A.splits.reduce((a, s) => a + s.ms, 0), inSplit = A.dist - A.splits.length * UM(), msIn = movingMs() - prev;
  const cmps = ['last', 'best'].map(w => ({ w, c: compareLine(w) })).filter(x => x.c);
  const live = { type, pts: A.pts, brk: A.brk, splits: A.splits };
  const alts = A.pts.map(p => p[3]).filter(a => a != null && isFinite(a));
  let elevSvg = '';
  if (alts.length > 8) {
    const n = Math.min(80, alts.length), step = alts.length / n, v = []; for (let i = 0; i < n; i++) v.push(alts[Math.floor(i * step)]);
    const mn = Math.min(...v), mx = Math.max(...v), rg = Math.max(8, mx - mn), W = 340, H = 64;
    const d = v.map((a, i) => `${i ? 'L' : 'M'}${(i / (n - 1) * W).toFixed(1)} ${(H - 6 - (a - mn) / rg * (H - 12)).toFixed(1)}`).join(' ');
    elevSvg = `<svg class="pm-elev" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d} L${W} ${H} L0 ${H}Z" class="a"/><path d="${d}" class="l"/></svg>`;
  }
  host.innerHTML = `<h3 class="pm-h">Right now</h3>
    <div class="pm-now"><div><b>${U} ${A.splits.length + 1}</b><span>${fmtD(Math.max(0, inSplit))} ${UL()} in · ${fmtT(msIn)}</span></div><div><b>${inSplit > 30 ? rateStr(type, msIn, inSplit) : '–'}<small> ${rateUnit(type)}</small></b><span>this ${U.toLowerCase()}</span></div></div>
    ${cmps.length ? `<h3 class="pm-h">You vs you</h3><div class="pm-vs">${cmps.map(({ w, c }) => `<div class="${c.ahead ? 'up' : c.even || c.done ? '' : 'down'}"><i aria-hidden="true">${c.ahead ? '▲' : c.even || c.done ? '•' : '▼'}</i><span>${esc(c.txt)}</span><small>${esc(CMP[w].name)}</small></div>`).join('')}</div>` : ''}
    ${A.splits.length ? splitsHTML({ ...live, pts: A.pts }) : ''}
    ${chartHTML(live)}
    <h3 class="pm-h">Elevation <span>${elevStr(A.gain)} gained</span></h3>${elevSvg || '<p class="pm-empty">Shows once you’ve covered some ground.</p>'}
    ${!A.splits.length && A.pts.length < 6 && !cmps.length ? '<p class="pm-empty">Splits, a pace chart and comparisons with your past activities fill in as you go.</p>' : ''}`;
}

function updateSignal() {
  const el = $('#tksig'); if (!el) return;
  const l = gpsFix ? sigLevel(gpsFix.acc) : 0;
  el.className = 'tk-sig l' + l;
  if (demo) { el.className = 'tk-sig l4'; el.querySelector('.tx').textContent = 'Demo GPS'; return; }
  el.querySelector('.tx').textContent = A && A.state !== 'pause' ? (l >= 2 ? 'GPS' : sigText(l)) : sigText(l);
}

let lastGoalP = -1;
/* the Dial: fills toward your goal, or through the current mile / km */
function dialState() {
  const g = goalState();
  if (g && !g.pace) return { p: g.p, lbl: g.done ? 'Goal reached' : g.left, goal: true, done: g.done };
  const U = UM(), into = A.dist - A.splits.length * U, n = A.splits.length + 1;
  return { p: Math.max(0, Math.min(1, into / U)), lbl: `${UL() === 'mi' ? 'Mile' : 'Km'} ${n} · ${fmtD(Math.max(0, U - into))} to go` };
}
/* one line of the most useful news: a fresh split, then a goal pace, then you vs your best */
function insight() {
  const ls = A.splits[A.splits.length - 1], pv = A.splits[A.splits.length - 2], U = UL() === 'mi' ? 'Mile' : 'Km';
  if (ls && A.splitAt && nowMs() - A.splitAt < 30000) {
    const v = TYPES[A.type].pace ? fmtT(ls.ms) : speedStr(ls.ms, UM()) + ' ' + rateUnit(A.type);
    let d = ''; let cls = '';
    if (pv) { const ds = Math.round((pv.ms - ls.ms) / 1000); if (Math.abs(ds) >= 2) { d = `${Math.abs(ds)}s ${ds > 0 ? 'faster' : 'slower'} than the last`; cls = ds > 0 ? 'up' : 'down'; } else d = 'Even with the last'; }
    return { cls, ic: 'split', t: `${U} ${A.splits.length} · ${v}`, s: d };
  }
  const g = goalState(); if (g && g.pace && g.left !== 'Holding target shows here') return { cls: g.on ? 'up' : 'down', ic: 'goal', t: g.txt, s: g.left };
  const c = compareLine('best') || compareLine('last');
  if (c && !c.done) return { cls: c.ahead ? 'up' : c.even ? '' : 'down', ic: 'pr', t: c.txt, s: '' };
  if (CMP && CMP.longest && A.dist > CMP.longest) return { cls: 'up', ic: 'pr', t: `Your longest ${noun(A.type)} yet`, s: '' };
  return null;
}
const INS_IC = { split: '<svg viewBox="0 0 24 24"><path d="M5 20V4m0 0h11l-2 4 2 4H5"/></svg>', goal: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/></svg>', pr: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>' };
function tick() {
  if (A) { autoPauseCheck(); pill(); watchSend(); if (A.state === 'rec') { goalCheck(); milestoneCheck(); } }
  if (ui !== 'rec' || !A) return;
  try { drawRt(); } catch (_) {}
  const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
  const mv = k => { try { return METRICS[k].v(); } catch (_) { return ['–', '']; } };
  const hero = A.indoor ? [fmtT(movingMs()), ''] : mv('dist');
  const hv = $('#dlCv'); if (hv && hv.textContent !== hero[0]) { hv.textContent = hero[0]; if (!A.indoor && !RM()) { hv.classList.remove('bump'); void hv.offsetWidth; hv.classList.add('bump'); } }
  if (hv) hv.classList.toggle('long', hero[0].length >= 6);
  if (A.indoor) { set('rxP1', A.dist > 0 ? fmtD(A.dist) : '–'); set('rxP2', fmtT(elapsedMs())); }
  else { set('rxP1', fmtT(movingMs())); const av = mv('avg'); set('rxP2', av[0]); set('rxP2u', av[1]); }
  document.querySelectorAll('#pmGrid .pm-m').forEach(m => { const v = mv(m.dataset.mk); const a = m.querySelector('.v'), u = m.querySelector('.u'); if (a.textContent !== v[0]) a.textContent = v[0]; if (u.textContent !== v[1]) u.textContent = v[1]; });
  set('tkDist', fmtD(A.dist)); set('dlBt', fmtT(movingMs())); set('dlBp', mv('cur')[0]);
  const ds = A.indoor ? indoorProg() : dialState(), pb = $('#rxPb');
  if (pb) { pb.style.transform = `scaleX(${Math.max(0, Math.min(1, ds.p)).toFixed(4)})`; pb.parentNode.classList.toggle('done', !!ds.done); pb.parentNode.hidden = ds.p == null; }
  set('dlDl', ds.lbl || '');
  const ie = $('#dlIns'); if (ie) { const n = insight(); const h = n ? `<span class="i ${n.cls}">${INS_IC[n.ic]}</span><span class="t"><b>${esc(n.t)}</b>${n.s ? `<small>${esc(n.s)}</small>` : ''}</span>` : ''; if (ie._h !== h) { ie._h = h; ie.innerHTML = h; ie.classList.toggle('on', !!n); } }
  const he = $('#dlHr'); if (he) { const on = !!(A.hrAt && nowMs() - A.hrAt < 15000); he.hidden = !on; if (on) { const t = String(Math.round(A.hr)); const b = he.querySelector('b'); if (b.textContent !== t) b.textContent = t; } }
  if (map && A.splits.length !== splitMkN) drawSplitMarks();
}
/* a quiet tap on the wrist for moments that matter */
const RM = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
/* indoor: only a time goal can be followed live */
function indoorProg() { const g = A.goal; if (g && g.kind === 'time') { const m = movingMs(); return { p: Math.min(1, m / g.ms), done: m >= g.ms, lbl: m >= g.ms ? 'Goal reached' : `${fmtT(g.ms - m)} to go` }; } return { p: null, lbl: 'Treadmill or track · no GPS used' }; }
function milestoneCheck() {
  A.gmarks = A.gmarks || {};
  if (CMP && CMP.longest && A.dist > CMP.longest && A.dist > 800 && !A.gmarks.longest) { A.gmarks.longest = 1; haptic('success'); flashMsg(`Longest ${noun(A.type)} yet`, `${fmtD(A.dist)} ${UL()}`); }
  const c = A.splits.length && compareLine('best');
  if (c && c.ahead && c.s >= 10 && !A.gmarks.prAhead) { A.gmarks.prAhead = 1; haptic('medium'); }
}
function drawSplitMarks() {
  if (!map || !A) return;
  if (splitMkN > A.splits.length) { splitMks.forEach(m => { try { m.remove(); } catch (_) {} }); splitMks = []; splitMkN = 0; }
  for (let i = splitMkN; i < A.splits.length; i++) { const s = A.splits[i]; if (!s.ll) continue; splitMks.push(L.marker(s.ll, { icon: L.divIcon({ className: 'dl-sm', html: `<b>${i + 1}</b>`, iconSize: [22, 22] }), interactive: false, keyboard: false }).addTo(map)); }
  splitMkN = A.splits.length;
}

/* ---------- lifecycle ---------- */
async function openRecorder() {
  const p = $('#tk-pill'); if (p && (!A || A.state === 'done')) p.remove();
  if (!A && !indoorSel()) { const ok = await ensurePermissions(); if (!ok) return; }
  ui = A ? 'rec' : 'setup'; follow = true; ctlState = '';
  if (A && !CMP) loadCompare(A.type);
  if (A && A.watchOn) watchListen();
  try { AWAKE() && (await AWAKE().keepAwake()); } catch (_) {}
  renderRecorder();
  if (!A) { if (!indoorSel()) startPreview(); } else if (!A.indoor) startTracking();
  clearInterval(tickIv); tickIv = setInterval(tick, 1000);
}

async function startActivity() {
  const t = nowMs();
  try { (window.dtrack || function () {})('run_started', { type: settings.type, indoor: !!indoorSel() }); } catch (_) {}
  const mode = settings.mode || 'quick';
  A = { v: 1, id: String(t), type: settings.type, unit: settings.unit, mode, indoor: indoorSel(), goal: mode === 'goal' ? goalAbs({ ...goalDefaults(), ...(settings.goal || {}) }, settings.type) : null, gmarks: {}, state: 'rec', startedAt: t, segStart: t, movingMs: 0, dist: 0, gain: 0, altBuf: [], altRef: null, pts: [], brk: [], splits: [], lastMove: t, lastRaw: null, newSeg: false };
  page = mode === 'explore' ? 1 : 0; ctlState = ''; lastGoalP = -1; loadCompare(A.type);
  rawBuf = []; ui = 'rec';
  haptic('heavy'); sound('up'); say(A.goal ? `Starting ${noun(A.type)}. Goal: ${goalLabel(settings.goal, A.type).join(' ').replace('/mi', 'per mile').replace('/km', 'per kilometre')}.` : `Starting ${noun(A.type)}.`);
  if (A.indoor) await stopPreview(); else await startTracking();
  watchStart();
  if (!A.indoor && gpsFix && gpsFix.acc <= 25) onFix({ ...gpsFix, t: Date.now() });
  persist(); clearInterval(saveIv); saveIv = setInterval(persist, 5000);
  renderRecorder();
}
function pauseActivity(quiet) {
  if (A.state === 'rec') A.movingMs += nowMs() - A.segStart;
  A.segStart = null; A.state = 'pause'; A.newSeg = true; A.lastRaw = null; rawBuf = [];
  haptic('heavy'); persist(); if (quiet !== true) say('Paused.'); watchSay('pause'); render();
}
function resumeActivity() {
  if (!A || A.state === 'done') return;
  A.state = 'rec'; A.segStart = nowMs(); A.lastMove = nowMs();
  haptic('heavy'); persist(); say('Resumed.'); watchSay('resume'); render();
}
async function finishActivity() {try{window.DSound&&DSound.play('run_done')}catch(_){}
  if (A.state === 'rec') A.movingMs += nowMs() - A.segStart;
  try { (window.dtrack || function () {})('run_completed', { type: A.type, indoor: !!A.indoor }); } catch (_) {}
  watchSay('end');
  A.segStart = null; A.endedAt = nowMs(); A.state = 'done';
  await stopTracking(); clearInterval(saveIv); persist();
  haptic('success');
  if (A.indoor && !(A.dist > 0)) { const m = await indoorDistance(); if (m > 0) { A.dist = m; persist(); } }
  try { const mv = movingMs(); window.__liveDone = { mode: A.type, title: nameFor(A.type, A.startedAt, A.indoor), distance: fmtD(A.dist), unit: UL(), clockText: fmtT(mv), summary: `${fmtD(A.dist)} ${UL()} · ${fmtT(mv)} · ${rateStr(A.type, mv, A.dist)} ${rateUnit(A.type)}`, at: Date.now() }; } catch (_) {}
  await autoSave(buildRecord(A));
}
/* indoor runs have no GPS, so the distance comes from the treadmill: the app never guesses it */
function indoorDistance() {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'tk-confirm pm-sheetwrap';
    d.innerHTML = `<div class="pm-sheet rx-indist" role="dialog" aria-modal="true" aria-label="Indoor distance"><i class="grab" aria-hidden="true"></i>
      <h3>How far did you go?</h3><p class="rx-note">Enter the distance from your treadmill so your pace and splits are right. Skip to save the time only.</p>
      <label class="rx-inrow"><input id="rxInD" type="number" inputmode="decimal" step="0.01" min="0" max="100" placeholder="0.00" aria-label="Distance in ${settings.unit === 'mi' ? 'miles' : 'kilometres'}"><span>${settings.unit === 'mi' ? 'mi' : 'km'}</span></label>
      <button class="tk-btn p" data-ok>Save distance</button><button class="tk-link" data-skip>Skip</button></div>`;
    document.body.appendChild(d);
    const inp = d.querySelector('#rxInD'); setTimeout(() => { try { inp.focus(); } catch (_) {} }, 250);
    const done = v => { d.remove(); res(v); };
    d.querySelector('[data-ok]').onclick = () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (!(v > 0 && v < 200)) { inp.focus(); haptic('heavy'); return; } done(v * UM()); };
    d.querySelector('[data-skip]').onclick = () => done(0);
  });
}
/* Every finished activity saves itself: no Save button, nothing to lose */
async function autoSave(r) {
  if (!(r.dist > 0 || r.moving >= 60000)) { await clearActive(); toast('Nothing recorded, so nothing was saved'); closeAll(); return; }
  await recordActivity(r);
  showSummary(r, false, true);
  // a finished run, ride or walk of 1 km+ is a good moment for Apple's rating prompt (the app limits how often)
  if (r.dist >= 1000) try { window.__askReview && window.__askReview(); } catch (_) {}
}
async function recordActivity(r) {
  await files.write(r.id, r);
  const idx = (await index()).filter(x => x.id !== r.id);
  idx.unshift({ id: r.id, type: r.type, name: r.name, start: r.start, dist: r.dist, moving: r.moving, elapsed: r.elapsed, gain: r.gain, preview: preview(r.pts), ...(r.indoor ? { indoor: true } : {}) });
  await store.set(K.index, idx.slice(0, 1000));
  xpSync();
  await clearActive();
  toast(`${TYPES[r.type].n} saved · ${fmtD(r.dist)} ${UL()}`);
  try { if (r.dist >= 800) D().autoDaily && D().autoDaily(3); } catch (_) {}
  try { if (r.dist >= 400 && D().pushEvent) D().pushEvent(`${r.type === 'bike' ? 'rode' : r.type === 'walk' ? 'walked' : 'ran'} ${fmtD(r.dist)} ${UL()}`); } catch (_) {}
  try { D().hkWorkout && D().hkWorkout({ type: r.type === 'bike' ? 'bike' : r.type === 'walk' ? 'walk' : 'run', name: r.name, start: new Date(r.start).toISOString(), end: new Date(r.end).toISOString(), meters: Math.round(r.dist), route: r.pts.map(p => [p[0], p[1]]) }); } catch (_) {}
  renderCard();
}
const buildRecord = a => ({ id: a.id, type: a.type, ...(a.indoor ? { indoor: true } : {}), name: nameFor(a.type, a.startedAt, a.indoor), start: a.startedAt, end: a.endedAt || nowMs(), moving: a.movingMs, elapsed: (a.endedAt || nowMs()) - a.startedAt, dist: a.dist, gain: a.gain, pts: a.pts, brk: a.brk, splits: a.splits, unit: a.unit, ...(a.hrN ? { avgHr: Math.round(a.hrSum / a.hrN), maxHr: Math.round(a.hrMax) } : {}) });

/* crash-safe: the in-progress activity is written every 5 s and whenever the app goes to the background */
async function persist() { if (A) await store.set(K.active, A); }
async function clearActive() { A = null; await store.del(K.active); const p = $('#tk-pill'); if (p) p.remove(); }

/* ---------- confirm dialog (built in; system dialogs are avoided) ---------- */
function confirmBox(title, body, ok, fn, danger, noLbl, onNo) {
  const d = document.createElement('div'); d.className = 'tk-confirm';
  d.innerHTML = `<div class="tk-cbox" role="alertdialog" aria-modal="true"><h3>${esc(title)}</h3><p>${esc(body)}</p><div class="tk-crow"><button class="tk-btn" data-n>${esc(noLbl || 'Cancel')}</button><button class="tk-btn p ${danger ? 'danger' : ''}" data-y>${esc(ok)}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector('[data-n]').onclick = () => { d.remove(); if (onNo) onNo(); };
  d.querySelector('[data-y]').onclick = () => { d.remove(); fn(); };
}

/* ---------- summary / detail ---------- */
function statsHTML(r) {
  const type = r.type;
  return `<div class="tk-stats">
    <div><b>${fmtD(r.dist)}</b><span>${UL()}</span></div>
    <div><b>${rateStr(type, r.moving, r.dist)}</b><span>Avg ${rateLbl(type)} ${rateUnit(type)}</span></div>
    <div><b>${fmtT(r.moving)}</b><span>Moving time</span></div>
    <div><b>${fmtT(r.elapsed)}</b><span>Elapsed</span></div>
    <div><b>${elevStr(r.gain)}</b><span>Elev. gain</span></div>
    <div><b>${maxRate(r)}</b><span>${TYPES[type].pace ? 'Best pace' : 'Max speed'}</span></div></div>`;
}
function maxRate(r) {
  const P = r.pts || []; if (P.length < 3) return '–';
  let best = TYPES[r.type].pace ? Infinity : 0, j = 0;
  for (let i = 0; i < P.length; i++) { let d = 0; j = i; while (j < P.length - 1 && P[j + 1][2] - P[i][2] <= 30000) { d += hav(P[j], P[j + 1]); j++; } const dt = P[j][2] - P[i][2]; if (dt >= 15000 && d > 20) { const v = d / dt; best = TYPES[r.type].pace ? Math.min(best, dt / d) : Math.max(best, v); } }
  if (!isFinite(best) || !best) return '–';
  return TYPES[r.type].pace ? paceStr(best * UM(), UM()) : ((best * 3600000) / UM()).toFixed(1);
}
function splitsHTML(r) {
  if (!r.splits || !r.splits.length) return '';
  const ms = r.splits.map(s => s.ms), best = Math.min(...ms), worst = Math.max(...ms);
  let prevAlt = r.pts && r.pts[0] ? r.pts[0][3] : null;
  return `<h3 class="tk-h">Splits</h3><table class="tk-splits"><thead><tr><th>${UL() === 'mi' ? 'Mile' : 'Km'}</th><th>${TYPES[r.type].pace ? 'Pace' : 'Speed'}</th><th></th><th>Elev</th></tr></thead><tbody>
  ${r.splits.map((s, i) => { const w = worst === best ? 100 : 45 + 55 * (worst - s.ms) / (worst - best); const de = s.alt != null && prevAlt != null ? s.alt - prevAlt : null; prevAlt = s.alt != null ? s.alt : prevAlt;
    return `<tr><td>${i + 1}</td><td>${TYPES[r.type].pace ? fmtT(s.ms) : speedStr(s.ms, UM())}</td><td><i style="width:${w}%"></i></td><td>${de == null ? '–' : (de >= 0 ? '+' : '') + elevStr(de)}</td></tr>`; }).join('')}</tbody></table>`;
}
function chartHTML(r) {
  const P = r.pts || []; if (P.length < 6) return '';
  const vals = []; let acc = 0, t0 = P[0][2], seg = 0; const SEG = Math.max(80, UM() / 10);
  const brS = new Set(r.brk || []); for (let i = 1; i < P.length; i++) { if (brS.has(i)) { t0 = P[i][2]; seg = 0; continue; } const d = hav(P[i - 1], P[i]); acc += d; seg += d; if (seg >= SEG) { const dt = P[i][2] - t0; if (dt > 0) vals.push(TYPES[r.type].pace ? dt / 1000 / (seg / UM()) : (seg / UM()) / (dt / 3600000)); t0 = P[i][2]; seg = 0; } }
  const v = vals.filter(x => isFinite(x) && x > 0 && (TYPES[r.type].pace ? x < 2400 : x < 90)); if (v.length < 3) return '';
  const W = 340, H = 110, inv = TYPES[r.type].pace, mn = Math.min(...v), mx = Math.max(...v), rg = mx - mn || 1;
  const pts = v.map((x, i) => [i / (v.length - 1) * W, inv ? 10 + (x - mn) / rg * (H - 20) : H - 10 - (x - mn) / rg * (H - 20)]);
  const d = 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
  const avg = v.reduce((a, b) => a + b, 0) / v.length, ay = inv ? 10 + (avg - mn) / rg * (H - 20) : H - 10 - (avg - mn) / rg * (H - 20);
  const lab = x => (inv ? `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, '0')}` : x.toFixed(1));
  return `<h3 class="tk-h">${inv ? 'Pace' : 'Speed'}</h3><div class="tk-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="tkcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--org)" stop-opacity=".45"/><stop offset="1" style="stop-color:var(--org)" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} L${W} ${H} L0 ${H}Z" fill="url(#tkcg)"/><line x1="0" x2="${W}" y1="${ay}" y2="${ay}" class="avg"/><path d="${d}" class="ln"/></svg>
    <div class="tk-cl"><span>${inv ? 'Fastest' : 'Top'} ${lab(inv ? mn : mx)} ${rateUnit(r.type)}</span><span>Avg ${lab(avg)}</span><span>${inv ? 'Slowest' : 'Low'} ${lab(inv ? mx : mn)}</span></div></div>`;
}


/* ---------- Share sticker: a transparent PNG (route + stats) to drop on a story or photo. DIALED's own design. ---------- */
const STK_W = 1080, STK_H = 1800;
async function stickerFont() { try { await document.fonts.load('120px DialedDisplay'); } catch (_) {} return document.fonts && document.fonts.check && document.fonts.check('40px DialedDisplay') ? 'DialedDisplay' : 'Impact, "Arial Narrow", sans-serif'; }
function stkRoute(ctx, r, box) {
  const pts = (r.pts || []).filter(p => isFinite(p[0]) && isFinite(p[1]));
  if (pts.length < 2) return false;
  const lat0 = pts[0][0], k = Math.cos(lat0 * Math.PI / 180);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  pts.forEach(p => { const x = p[1] * k, y = -p[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const sc = Math.min(box.w / Math.max(1e-9, x1 - x0), box.h / Math.max(1e-9, y1 - y0));
  const ox = box.x + (box.w - (x1 - x0) * sc) / 2, oy = box.y + (box.h - (y1 - y0) * sc) / 2;
  const P = p => [ox + (p[1] * k - x0) * sc, oy + (-p[0] - y0) * sc];
  const c1 = ACC.a, c2 = ACC.hi;
  const g = ctx.createLinearGradient(box.x, box.y + box.h, box.x + box.w, box.y); g.addColorStop(0, c1); g.addColorStop(1, c2);
  const br = new Set(r.brk || []);
  const path = () => { ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p); if (i === 0 || br.has(i)) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.save(); if (box.dark) { ctx.save(); ctx.globalAlpha = .16; ctx.strokeStyle = ACC.a; ctx.lineWidth = 34; path(); ctx.stroke(); ctx.restore(); ctx.strokeStyle = 'rgba(0,0,0,0)'; ctx.lineWidth = 1; } else { ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 26; } path(); ctx.stroke(); ctx.restore();
  ctx.strokeStyle = g; ctx.lineWidth = 15; path(); ctx.stroke();
  const [sx, sy] = P(pts[0]), [ex, ey] = P(pts[pts.length - 1]);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, 17, 0, 7); ctx.fill(); ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(sx, sy, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 17, 0, 7); ctx.fill(); ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(ex, ey, 9, 0, 7); ctx.fill();
  return true;
}
async function makeSticker(r, style) {
  const F = await stickerFont();
  const cv = document.createElement('canvas'); cv.width = STK_W; cv.height = STK_H; const ctx = cv.getContext('2d');
  const shadow = on => { ctx.shadowColor = on ? 'rgba(0,0,0,.45)' : 'transparent'; ctx.shadowBlur = on ? 22 : 0; ctx.shadowOffsetY = on ? 3 : 0; };
  const T = TYPES[r.type];
  let top = 80;
  if (style === 'route' && stkRoute(ctx, r, { x: 150, y: 70, w: 780, h: 640 })) top = 770;
  else top = 20;
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; shadow(true);
  // distance: the hero number
  ctx.font = `${style === 'route' ? 230 : 300}px ${F}`;
  ctx.fillText(fmtD(r.dist), STK_W / 2, top + (style === 'route' ? 200 : 260));
  ctx.font = `700 46px -apple-system, "SF Pro Text", Inter, Arial, sans-serif`;
  const unitW = settings.unit === 'mi' ? 'MILES' : 'KILOMETRES';
  const y2 = top + (style === 'route' ? 262 : 336);
  ctx.save(); ctx.globalAlpha = .9; if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '10px'; ctx.fillText(`${unitW} · ${T.verb.toUpperCase()}`, STK_W / 2, y2); ctx.restore();
  // stat row: three columns separated by thin rules
  const cols = [[rateStr(r.type, r.moving, r.dist), T.pace ? `PACE /${UL().toUpperCase()}` : (settings.unit === 'mi' ? 'MPH' : 'KM/H')], [fmtT(r.moving), 'TIME'], [elevStr(r.gain || 0).replace(' ', ''), 'CLIMB']];
  const y3 = y2 + 140, cw = 300, x0 = STK_W / 2 - cw;
  cols.forEach(([v, l], i) => {
    const cx = x0 + i * cw; shadow(true);
    ctx.font = `110px ${F}`; ctx.fillStyle = '#fff'; ctx.fillText(v, cx, y3);
    ctx.font = `700 30px -apple-system, "SF Pro Text", Inter, Arial, sans-serif`; ctx.save(); ctx.globalAlpha = .85; if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '6px'; ctx.fillText(l, cx, y3 + 52); ctx.restore();
    if (i) { shadow(false); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(cx - cw / 2 - 1.5, y3 - 92, 3, 140); }
  });
  // DIALED mark
  shadow(true); if (!(await drawLogo(ctx, STK_W / 2, y3 + 128, 300))) { ctx.font = `64px ${F}`; ctx.fillStyle = '#fff'; ctx.save(); if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '8px'; ctx.fillText('DIALED', STK_W / 2, y3 + 190); ctx.restore(); }
  const c1 = ACC.a, c2 = ACC.hi; const g = ctx.createLinearGradient(STK_W / 2 - 90, 0, STK_W / 2 + 90, 0); g.addColorStop(0, c1); g.addColorStop(1, c2);
  shadow(false); ctx.fillStyle = g; ctx.fillRect(STK_W / 2 - 90, y3 + 214, 180, 8);
  // trim empty space at the bottom
  const used = Math.min(STK_H, y3 + 260); const out = document.createElement('canvas'); out.width = STK_W; out.height = used; out.getContext('2d').drawImage(cv, 0, 0);
  return out;
}
/* Story card: a full 9:16 image for Instagram Stories, black with chrome type and the route in DIALED green */
/* the app's own DIALED wordmark (white), drawn centred at x with its top at y */
async function drawLogo(ctx, x, y, w) {
  try {
    let svg = D().brandSvg ? D().brandSvg('wmono') : ''; if (!svg) return false;
    if (!/xmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const img = new Image(); const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const h = w * (img.naturalHeight || 1) / (img.naturalWidth || 1); ctx.drawImage(img, x - w / 2, y, w, h); return true;
  } catch (_) { return false; }
}
async function makeStory(r) {
  const F = await stickerFont(), SF = '-apple-system, "SF Pro Display", Inter, "Helvetica Neue", Arial, sans-serif';
  const W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = .10; const glow = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 760); glow.addColorStop(0, ACC.a); glow.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H); ctx.restore();
  const chrome = () => '#FFFFFF';
  const T = TYPES[r.type], sp = (px, t, x, y, a) => { ctx.save(); if (ctx.letterSpacing !== undefined) ctx.letterSpacing = px + 'px'; ctx.globalAlpha = a == null ? 1 : a; ctx.fillText(t, x, y); ctx.restore(); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (!(await drawLogo(ctx, W / 2, 112, 300))) { ctx.font = `64px ${F}`; ctx.fillStyle = '#FFFFFF'; sp(10, 'DIALED', W / 2, 172); }
  ctx.font = `600 30px ${SF}`; ctx.fillStyle = '#8E8E96'; sp(6, `${(r.indoor ? 'INDOOR ' : '') + T.verb.toUpperCase()} · ${new Date(r.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase()}`, W / 2, 236);
  let y = 330;
  if (r.pts && r.pts.length > 1 && stkRoute(ctx, r, { x: 170, y, w: 740, h: 700, dark: true })) y += 760; else y += 120;
  const big = r.dist > 0 ? fmtD(r.dist) : fmtT(r.moving);
  ctx.font = `800 260px ${SF}`; ctx.fillStyle = chrome(y, y + 250); sp(-6, big, W / 2, y + 230);
  ctx.font = `700 34px ${SF}`; ctx.fillStyle = '#A1A1AA'; sp(9, r.dist > 0 ? (settings.unit === 'mi' ? 'MILES' : 'KILOMETRES') : 'TIME', W / 2, y + 300);
  const cols = [[fmtT(r.moving), 'TIME'], [r.dist > 0 ? rateStr(r.type, r.moving, r.dist) : '–', T.pace ? `PACE /${UL().toUpperCase()}` : (settings.unit === 'mi' ? 'MPH' : 'KM/H')]];
  if (!r.indoor && r.gain >= 1) cols.push([elevStr(r.gain).replace(' ', ''), 'CLIMB']);
  const cw = 300, x0 = W / 2 - cw * (cols.length - 1) / 2, yy = y + 470;
  cols.forEach(([v, l], i) => { const cx = x0 + i * cw; ctx.font = `700 92px ${SF}`; ctx.fillStyle = '#F5F5F7'; sp(-2, v, cx, yy); ctx.font = `600 26px ${SF}`; ctx.fillStyle = '#8E8E96'; sp(5, l, cx, yy + 52);
    if (i) { ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(cx - cw / 2 - 1, yy - 80, 2, 140); } });
  ctx.fillStyle = ACC.a; ctx.beginPath(); ctx.arc(W / 2, H - 150, 7, 0, 7); ctx.fill();
  ctx.font = `600 28px ${SF}`; ctx.fillStyle = '#6E6E76'; sp(2, r.name || '', W / 2, H - 96);
  return cv;
}
async function shareSticker(cv, r) {
  const name = `dialed-${r.type}-${new Date(r.start).toISOString().slice(0, 10)}.png`;
  const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
  try {
    if (FS() && SHARE()) {
      const data = cv.toDataURL('image/png').split(',')[1];
      const w = await FS().writeFile({ path: name, data, directory: 'CACHE' });
      await SHARE().share({ title: 'My ' + TYPES[r.type].n.toLowerCase(), files: [w.uri] });
      return;
    }
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Image saved');
  } catch (e) { if (!/cancel|abort/i.test(String(e && (e.message || e)))) toast('Couldn’t share the image'); }
}
async function openSticker(r) {
  const d = document.createElement('div'); d.className = 'tk-confirm tk-stk';
  let style = 'story';
  d.innerHTML = `<div class="tk-cbox rx-share" role="dialog" aria-modal="true" aria-label="Share"><h3>Share your ${esc(noun(r.type))}</h3><p id="rxShP">A full card for your Instagram story.</p>
    <div class="tk-stkseg" role="tablist"><button data-s="story">Story</button><button data-s="route" ${r.pts && r.pts.length > 1 ? '' : 'disabled'}>Sticker</button><button data-s="stats">Stats only</button></div>
    <div class="tk-stkprev"><img alt="Preview of your share image"></div>
    <div class="tk-crow"><button class="tk-btn" data-n>Close</button><button class="tk-btn p" data-y>Share</button></div></div>`;
  document.body.appendChild(d);
  let cv = null;
  const draw = async () => { d.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === style))); const P = d.querySelector('#rxShP'); if (P) P.textContent = style === 'story' ? 'A full card for your Instagram story.' : 'A see-through sticker to drop on your own photo.'; cv = style === 'story' ? await makeStory(r) : await makeSticker(r, style); d.querySelector('img').src = cv.toDataURL('image/png'); d.querySelector('.tk-stkprev').classList.toggle('story', style === 'story'); };
  d.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b && e.target === d) { d.remove(); return; } if (!b) return;
    if (b.dataset.s) { style = b.dataset.s; haptic('light'); await draw(); return; }
    if (b.hasAttribute('data-n')) { d.remove(); return; }
    if (b.hasAttribute('data-y') && cv) { haptic('medium'); await shareSticker(cv, r); }
  });
  await draw();
}

/* after the activity: what it means for today's food, recovery and the next session */
function afterHTML(r, cal) {
  const sameDay = new Date(r.start).toDateString() === new Date().toDateString(); if (!sameDay) return '';
  let f = null, w = null; try { f = D().foodToday ? D().foodToday() : null; } catch (_) {} try { w = D().nextWO ? D().nextWO() : null; } catch (_) {}
  const rows = [];
  if (cal != null || f) rows.push(`<div class="af-r"><span class="af-i">${AF.fuel}</span><span class="af-t"><b>${cal != null ? `Burned about ${Math.round(cal).toLocaleString()} cal` : 'Fuel'}</b><small>${f ? (f.left > 0 ? `${f.left.toLocaleString()} cal left in today’s plan` : 'You’ve hit today’s calories') + (f.protGoal ? ` · protein ${Math.round(f.prot)} of ${f.protGoal} g` : '') : 'Log what you eat to keep your plan on track'}</small></span></div>`);
  if (r.moving >= 30 * 60000) rows.push(`<div class="af-r"><span class="af-i">${AF.rec}</span><span class="af-t"><b>Recover well</b><small>20–30 g protein and some carbs in the next hour helps you bounce back.</small></span></div>`);
  if (w && (w.name || w.next)) rows.push(`<button class="af-r" data-gotrain><span class="af-i">${AF.wo}</span><span class="af-t"><b>${w.name ? 'Today: ' + esc(w.name) : 'Next: ' + esc(w.next)}</b><small>${w.name ? 'Your planned workout is still on today' : esc(w.nextDow || '') + ' · today is a rest day from lifting'}</small></span><span class="af-c" aria-hidden="true">›</span></button>`);
  if (!rows.length) return '';
  return `<h3 class="tk-h">After this</h3><div class="af">${rows.join('')}${f ? '<button class="af-go" data-gofood>Log a meal</button>' : ''}</div>`;
}
const AF = {
  fuel: '<svg viewBox="0 0 24 24"><path d="M12 3c3 4 6 6.5 6 10.5a6 6 0 0 1-12 0C6 9.5 9 7 12 3Z"/></svg>',
  rec: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v4h-4"/></svg>',
  wo: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>'
};
const SHAREIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
/* hero number counts up once when the run is saved */
function countUp(el, to, dp, ms) {
  if (!el) return; const t0 = performance.now(), fmt = v => v.toFixed(dp);
  const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = fmt(to); };
  el.textContent = fmt(0); requestAnimationFrame(step);
}
/* personal records and "you vs your similar runs", from runs saved before this one */
async function rxInsights(r) {
  const T = TYPES[r.type], nn = noun(r.type), pace = a => a.moving / a.dist;
  const prev = (await index()).filter(a => a.id !== r.id && (a.type || 'run') === r.type && a.start < r.start && a.moving > 0);
  if (!prev.length) return `<div class="rx-cmp"><span class="i">${INS_IC.pr}</span><div><b>Your first ${nn} in DIALED</b><small>Future ${nn}s compare against this one.</small></div></div>`;
  const prs = [], wd = prev.filter(a => a.dist > 0);
  if (r.dist >= 400 && r.dist > Math.max(0, ...wd.map(a => a.dist))) prs.push([`Longest ${nn}`, `${fmtD(r.dist)} ${UL()}`]);
  const ok = wd.filter(a => a.dist >= UM());
  if (r.dist >= UM() && ok.length && pace(r) < Math.min(...ok.map(pace))) prs.push([T.pace ? 'Fastest pace' : 'Fastest average speed', `${rateStr(r.type, r.moving, r.dist)} ${rateUnit(r.type)}`]);
  if (!r.indoor && r.gain >= 10 && r.gain > Math.max(0, ...prev.map(a => a.gain || 0))) prs.push(['Most climbing', elevStr(r.gain)]);
  if (r.moving >= 600000 && r.moving > Math.max(0, ...prev.map(a => a.moving || 0))) prs.push([`Longest ${nn} by time`, fmtT(r.moving)]);
  let h = prs.map(([t, v]) => `<div class="rx-pr"><span class="i">${INS_IC.pr}</span><div><b>New record · ${esc(t)}</b><small>${esc(v)}</small></div></div>`).join('');
  if (r.dist >= 400) {
    const sim = wd.filter(a => Math.abs(a.dist - r.dist) <= r.dist * 0.2 && !a.indoor === !r.indoor).slice(0, 12);
    if (sim.length) {
      const avg = sim.reduce((t, a) => t + a.moving, 0) / sim.reduce((t, a) => t + a.dist, 0), mine = pace(r);
      const lbl = `than your average on ${sim.length} similar ${nn}${sim.length === 1 ? '' : 's'}`;
      if (T.pace) { const ds = Math.round((avg - mine) * UM() / 1000); h += Math.abs(ds) < 2 ? `<div class="rx-cmp"><span class="i">${INS_IC.split}</span><div><b>Right on your usual pace</b><small>${esc(lbl.replace('than ', 'compared with '))}</small></div></div>` : `<div class="rx-cmp ${ds > 0 ? 'up' : 'down'}"><span class="i">${INS_IC.split}</span><div><b>${Math.abs(ds)}s ${rateUnit(r.type)} ${ds > 0 ? 'faster' : 'slower'}</b><small>${esc(lbl)}</small></div></div>`; }
      else { const dv = 3600000 / UM() * (1 / mine - 1 / avg); h += `<div class="rx-cmp ${dv >= 0 ? 'up' : 'down'}"><span class="i">${INS_IC.split}</span><div><b>${Math.abs(dv).toFixed(1)} ${rateUnit(r.type)} ${dv >= 0 ? 'faster' : 'slower'}</b><small>${esc(lbl)}</small></div></div>`; }
    }
  }
  return h;
}
function showSummary(r, isNew, justSaved) {
  ui = isNew ? 'summary' : 'detail';
  const T = TYPES[r.type], hasRoute = r.pts && r.pts.length > 1;
  const when = new Date(r.start).toLocaleString(undefined, { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const cal = caloriesFor(r.type, r.dist, r.moving);
  const cells = [[fmtT(r.moving), 'Time'], [r.dist > 0 ? rateStr(r.type, r.moving, r.dist) : '–', `Avg ${rateLbl(r.type)} ${rateUnit(r.type)}`], [r.indoor ? '–' : elevStr(r.gain || 0), 'Elev. gain'],
    [maxRate(r), T.pace ? 'Best pace' : 'Max speed'], r.avgHr ? [`${r.avgHr} bpm`, `Avg HR · max ${r.maxHr}`] : [fmtT(r.elapsed), 'Elapsed'], cal == null ? [new Date(r.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), 'Start time'] : [String(Math.round(cal)), 'Calories']];
  const unitWord = settings.unit === 'mi' ? 'Miles' : 'Kilometres';
  if (r.indoor) { cells.length = 0; cells.push([fmtT(r.moving), 'Time'], [r.dist > 0 ? rateStr(r.type, r.moving, r.dist) : '–', `Avg ${rateLbl(r.type)} ${rateUnit(r.type)}`], cal == null ? [fmtT(r.elapsed), 'Elapsed'] : [String(Math.round(cal)), 'Calories'], r.avgHr ? [`${r.avgHr} bpm`, 'Avg heart rate'] : [new Date(r.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), 'Start time']); }
  const el = shell(`<div class="sv rx-sum${justSaved ? ' rx-new' : ''}">
    <div class="sv-top"><button class="tk-x" data-close aria-label="Close">${IC.x}</button><span class="sp"></span>${isNew ? '' : `<button class="tk-x" data-stk aria-label="Share">${SHAREIC}</button>`}</div>
    <div class="sv-scroll">
      ${justSaved ? `<div class="rx-done"><b>${esc(T.n)} complete</b></div>` : ''}
      <div class="sv-head"><small>${esc(when)}${r.indoor ? ' · Indoor' : ''}</small><input class="sv-name" id="tkName" value="${esc(r.name)}" maxlength="50" aria-label="Activity name"></div>
      <div class="rx-shero"><b id="rxCount">${r.dist > 0 ? fmtD(r.dist) : fmtT(r.moving)}</b><span>${r.dist > 0 ? unitWord : 'Time'}</span></div>
      ${hasRoute ? `<div class="sv-mapc rx-mapc">${routeSVG(preview(r.pts), 340, 200)}<div class="tk-map sv-map" id="tkmap"></div></div>` : ''}
      <div class="rx-sgrid${cells.length === 4 ? ' g2' : ''}">${cells.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
      <div id="rxIns" class="rx-ins" aria-live="polite"></div>
      ${splitsHTML(r)}${chartHTML(r)}${afterHTML(r, cal)}
      <div class="sv-btns">${isNew ? `<button class="tk-btn p" data-save>Save ${T.n.toLowerCase()}</button><button class="tk-link danger" data-discard>Discard</button>`
        : `<button class="tk-btn p rx-save" data-done>${justSaved ? `Save ${T.n.toLowerCase()}` : 'Done'}</button>${justSaved ? '<small class="rx-saved">Already saved to your history, so nothing’s lost.</small>' : ''}<button class="tk-btn sv-sh" data-stk2>${SHAREIC}Share to your story</button><button class="tk-link danger" data-del>Delete activity</button>`}</div>
    </div></div>`);
  rxInsights(r).then(h => { const b = el.querySelector('#rxIns'); if (b && b.isConnected) { b.innerHTML = h; b.classList.toggle('on', !!h); } }).catch(() => {});
  if (justSaved && r.dist > 0 && !RM()) countUp(el.querySelector('#rxCount'), r.dist / UM(), 2, 900);
  destroyMap();
  if (hasRoute) {
    map = mapInit($('#tkmap'));
    if (map) {
      const c1 = ACC.a, c2 = ACC.a, segs = segments(r);
      L.polyline(segs, { color: c2, weight: 12, opacity: 0.35, lineCap: 'round', lineJoin: 'round', smoothFactor: 1.5 }).addTo(map);
      const ln = L.polyline(segs, { color: c1, weight: 6, lineCap: 'round', lineJoin: 'round', smoothFactor: 1.5 }).addTo(map);
      const a = r.pts[0], z = r.pts[r.pts.length - 1];
      L.circleMarker([a[0], a[1]], { radius: 7, color: '#fff', weight: 3, fillColor: ACC.a, fillOpacity: 1 }).addTo(map);
      L.marker([z[0], z[1]], { icon: L.divIcon({ className: 'tk-finish', html: '<i></i>', iconSize: [22, 22] }) }).addTo(map);
      (r.splits || []).forEach((s, i) => { if (s.ll) L.marker(s.ll, { icon: L.divIcon({ className: 'dl-sm', html: `<b>${i + 1}</b>`, iconSize: [22, 22] }), interactive: false, keyboard: false }).addTo(map); });
      setTimeout(() => { try { map.invalidateSize(); map.fitBounds(ln.getBounds(), { padding: [28, 28] }); } catch (_) {} }, 60);
      map.fitBounds(ln.getBounds(), { padding: [28, 28] });
    }
  }
  const q = s => el.querySelector(s);
  const nameVal = () => (q('#tkName').value || r.name).trim().slice(0, 50);
  const shut = async () => { destroyMap(); const t = $('#trk'); if (t) t.hidden = true; document.body.classList.remove('tk-open'); ui = null; try { AWAKE() && (await AWAKE().allowSleep()); } catch (_) {} renderCard(); };
  const leave = async () => { if (!isNew && nameVal() !== r.name) await renameActivity(r.id, nameVal()); if (justSaved || backTo !== 'history') shut(); else openHistory(); };
  const backTo = justSaved ? 'card' : (ui === 'detail' && $('#trk') && document.body.dataset.tkFrom) || 'history';
  q('[data-close]').onclick = () => (isNew ? confirmBox('Discard this activity?', 'It won’t be saved.', 'Discard', discardActivity, true) : leave());
  const nm = q('#tkName'); if (nm && !isNew) nm.addEventListener('change', async () => { const v = nameVal(); if (v && v !== r.name) { await renameActivity(r.id, v); r.name = v; } });
  if (q('[data-save]')) q('[data-save]').onclick = () => saveActivity({ ...r, name: nameVal() });
  if (q('[data-discard]')) q('[data-discard]').onclick = () => confirmBox('Discard this activity?', 'It won’t be saved.', 'Discard', discardActivity, true);
  if (q('[data-done]')) q('[data-done]').onclick = leave;
  if (q('[data-gofood]')) q('[data-gofood]').onclick = async () => { await shut(); try { D().goTab && D().goTab('meals'); } catch (_) {} };
  if (q('[data-gotrain]')) q('[data-gotrain]').onclick = async () => { await shut(); try { D().goTab && D().goTab('train'); } catch (_) {} };
  el.querySelectorAll('[data-stk],[data-stk2]').forEach(b => b.onclick = () => openSticker({ ...r, name: nameVal() }));
  if (q('[data-del]')) q('[data-del]').onclick = () => confirmBox('Delete this activity?', 'This can’t be undone.', 'Delete', async () => { await deleteActivity(r.id); if (justSaved || backTo !== 'history') shut(); else openHistory(); }, true);
}

/* ---------- history ---------- */
async function index() { return (await store.get(K.index)) || []; }
/* a small summary the app's level system reads (activity count and total metres) */
async function xpSync() { try { const ix = await index(); localStorage.setItem('cut_actsum', JSON.stringify({ n: ix.length, m: Math.round(ix.reduce((t, a) => t + (+a.dist || 0), 0)) })); } catch (_) {} }
const preview = pts => { if (!pts || pts.length < 2) return []; const n = Math.ceil(pts.length / 60); return pts.filter((_, i) => i % n === 0 || i === pts.length - 1).map(p => [p[0], p[1]]); };
function routeSVG(pts, w, h) {
  if (!pts || pts.length < 2) return `<svg viewBox="0 0 ${w} ${h}" class="tk-rsvg"></svg>`;
  const la = pts.map(p => p[0]), lo = pts.map(p => p[1]), c = Math.cos(((Math.min(...la) + Math.max(...la)) / 2) * Math.PI / 180);
  const x0 = Math.min(...lo), y0 = Math.min(...la), sx = (Math.max(...lo) - x0) * c || 1e-9, sy = (Math.max(...la) - y0) || 1e-9, k = Math.min((w - 10) / sx, (h - 10) / sy), ox = (w - sx * k) / 2, oy = (h - sy * k) / 2;
  const d = 'M' + pts.map(p => (ox + (p[1] - x0) * c * k).toFixed(1) + ' ' + (h - oy - (p[0] - y0) * k).toFixed(1)).join(' L');
  return `<svg viewBox="0 0 ${w} ${h}" class="tk-rsvg"><path d="${d}"/></svg>`;
}
async function saveActivity(r) {
  await files.write(r.id, r);
  const idx = await index();
  idx.unshift({ id: r.id, type: r.type, name: r.name, start: r.start, dist: r.dist, moving: r.moving, elapsed: r.elapsed, gain: r.gain, preview: preview(r.pts), ...(r.indoor ? { indoor: true } : {}) });
  await store.set(K.index, idx.slice(0, 1000));
  xpSync();
  await clearActive();
  toast(`${TYPES[r.type].n} saved · ${fmtD(r.dist)} ${UL()}`);
  try { if (r.dist >= 800) D().autoDaily && D().autoDaily(3); } catch (_) {}
  try { if (r.dist >= 400 && D().pushEvent) D().pushEvent(`${r.type === 'bike' ? 'rode' : r.type === 'walk' ? 'walked' : 'ran'} ${fmtD(r.dist)} ${UL()}`); } catch (_) {}
  try { D().hkWorkout && D().hkWorkout({ type: r.type === 'bike' ? 'bike' : r.type === 'walk' ? 'walk' : 'run', name: r.name, start: new Date(r.start).toISOString(), end: new Date(r.end).toISOString(), meters: Math.round(r.dist), route: r.pts.map(p => [p[0], p[1]]) }); } catch (_) {}
  destroyMap(); const el = $('#trk'); if (el) el.hidden = true; document.body.classList.remove('tk-open'); ui = null;
  try { AWAKE() && (await AWAKE().allowSleep()); } catch (_) {}
  renderCard();
}
async function discardActivity() { watchSay('end'); await stopTracking(); await clearActive(); haptic('heavy'); closeAll(); }
async function renameActivity(id, name) { const idx = await index(); const it = idx.find(x => x.id === id); if (it) it.name = name; await store.set(K.index, idx); const r = await files.read(id); if (r) { r.name = name; await files.write(id, r); } toast('Renamed'); }
async function deleteActivity(id) { await files.del(id); await store.set(K.index, (await index()).filter(x => x.id !== id)); xpSync(); toast('Activity deleted'); renderCard(); }

async function openHistory() {
  ui = 'history'; destroyMap();
  const type = settings.type || 'run', T = TYPES[type], nn = noun(type), DAY = 864e5;
  const idx = (await index()).filter(a => (a.type || 'run') === type);
  const now = new Date(), m0 = new Date(now); m0.setHours(0, 0, 0, 0); m0.setDate(now.getDate() - ((now.getDay() + 6) % 7)); const mon = m0.getTime();
  const mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const sum = (L, k) => L.reduce((t, a) => t + (+a[k] || 0), 0), rate = L => { const d = sum(L, 'dist'), m = sum(L.filter(a => a.dist > 0), 'moving'); return d > 0 ? rateStr(type, m, d) : '–'; };
  const wk = idx.filter(a => a.start >= mon), mo = idx.filter(a => a.start >= mStart);
  const weeks = []; for (let w = 7; w >= 0; w--) { const a0 = mon - w * 7 * DAY, L = idx.filter(a => a.start >= a0 && a.start < a0 + 7 * DAY); weeks.push({ a0, d: sum(L, 'dist'), L }); }
  const hi = Math.max(1, ...weeks.map(w => w.d));
  const bars = weeks.map((w, k) => `<div class="rx-wb${k === 7 ? ' on' : ''}"><i style="height:${w.d ? Math.max(6, Math.round(w.d / hi * 100)) : 0}%"></i><span>${k === 7 ? 'Now' : new Date(w.a0).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).replace(/ /, '\u00a0')}</span></div>`).join('');
  /* pace trend: weekly average, faster plotted higher */
  const pw = weeks.map((w, k) => { const D = sum(w.L, 'dist'), M = sum(w.L.filter(a => a.dist > 0), 'moving'); return D >= 400 ? { k, v: T.pace ? M / D : D / M } : null; }).filter(Boolean);
  let trend = '';
  if (pw.length >= 2) {
    const vs = pw.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1, W = 320, H = 70;
    const y = v => T.pace ? 10 + (v - mn) / rg * (H - 20) : H - 10 - (v - mn) / rg * (H - 20);
    const pts = pw.map(p => [(p.k / 7 * (W - 12) + 6).toFixed(1), y(p.v).toFixed(1)]);
    const first = pw[0], last = pw[pw.length - 1];
    const fmtR = v => T.pace ? paceStr(v * UM(), UM()) : (v * 3600000 / UM()).toFixed(1);
    const better = T.pace ? last.v < first.v : last.v > first.v, ds = T.pace ? Math.round(Math.abs(first.v - last.v) * UM() / 1000) : Math.abs((last.v - first.v) * 3600000 / UM()).toFixed(1);
    trend = `<div class="rx-card"><div class="rx-ch"><span>Average ${T.pace ? 'pace' : 'speed'}</span><b>${fmtR(last.v)} <small>${rateUnit(type)}</small></b></div>
      <svg class="rx-trend" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(p => p.join(',')).join(' ')}"/>${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 4 : 2.5}"/>`).join('')}</svg>
      <p class="rx-sub">${(T.pace ? ds < 2 : +ds < 0.1) ? 'Steady over the last few weeks' : `${T.pace ? ds + 's' : ds + ' ' + rateUnit(type)} ${better ? 'faster' : 'slower'} than ${Math.round((7 - first.k) || 1)} week${7 - first.k === 1 ? '' : 's'} ago`}</p></div>`;
  }
  /* records */
  const wd = idx.filter(a => a.dist > 0 && a.moving > 0), ok = wd.filter(a => a.dist >= UM());
  const best = (L, f) => L.length ? L.reduce((b, a) => (f(a) > f(b) ? a : b)) : null;
  const recs = [
    [`Longest ${nn}`, best(wd, a => a.dist), a => `${fmtD(a.dist)} ${UL()}`],
    [T.pace ? 'Fastest pace' : 'Fastest speed', best(ok, a => -a.moving / a.dist), a => `${rateStr(type, a.moving, a.dist)} ${rateUnit(type)}`],
    ['Most climbing', best(idx.filter(a => (a.gain || 0) >= 1 && !a.indoor), a => a.gain || 0), a => elevStr(a.gain)],
    ['Longest time', best(idx.filter(a => a.moving > 0), a => a.moving), a => fmtT(a.moving)]
  ].filter(x => x[1]);
  /* list, grouped by month */
  let lastM = '', list = '';
  idx.forEach(a => { const d = new Date(a.start), mk = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (mk !== lastM) { lastM = mk; const L = idx.filter(x => new Date(x.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) === mk); list += `<h4 class="rx-mh"><span>${esc(mk)}</span><small>${fmtD(sum(L, 'dist'))} ${UL()} · ${L.length} ${nn}${L.length === 1 ? '' : 's'}</small></h4>`; }
    list += `<button class="rx-row" data-id="${esc(a.id)}"><span class="rx-th">${a.preview && a.preview.length > 1 ? routeSVG(a.preview, 44, 44) : ICON[type]}</span><span class="rx-rt"><b>${esc(a.name)}</b><small>${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${fmtT(a.moving)}${a.dist > 0 ? ` · ${rateStr(type, a.moving, a.dist)} ${rateUnit(type)}` : ''}</small></span><span class="rx-rd"><b>${a.dist > 0 ? fmtD(a.dist) : '–'}</b><small>${UL()}</small></span></button>`; });
  const el = shell(`<div class="tk-hist rx-hist">
    <div class="rx-hh"><button class="tk-x" data-close aria-label="Close">${IC.x}</button><h2>${T.n === 'Bike' ? 'Rides' : T.n + 's'}</h2><span class="sp"></span></div>
    <div class="rx-tseg" role="radiogroup" aria-label="Activity type">${Object.keys(TYPES).map(k => `<button role="radio" data-ht="${k}" aria-pressed="${k === type}">${k === 'bike' ? 'Ride' : TYPES[k].n}</button>`).join('')}</div>
    ${idx.length ? `<div class="rx-card rx-tot">
      <div class="rx-t2"><div><span>This week</span><b>${fmtD(sum(wk, 'dist'))}<small> ${UL()}</small></b></div><div><span>This month</span><b>${fmtD(sum(mo, 'dist'))}<small> ${UL()}</small></b></div></div>
      <div class="rx-t3"><div><b>${mo.length}</b><span>${nn}s this month</span></div><div><b>${fmtT(sum(mo, 'moving'))}</b><span>time this month</span></div><div><b>${rate(mo)}</b><span>avg ${T.pace ? 'pace' : rateUnit(type)}</span></div></div>
      <div class="rx-wbars" aria-label="Distance per week, last 8 weeks">${bars}</div></div>
    ${trend}
    ${recs.length ? `<div class="rx-card"><div class="rx-ch"><span>Personal records</span></div>${recs.map(([n, a, f]) => `<button class="rx-rec" data-id="${esc(a.id)}"><span class="i">${INS_IC.pr}</span><span class="t"><b>${esc(n)}</b><small>${esc(a.name)} · ${new Date(a.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span><span class="v">${esc(f(a))}</span></button>`).join('')}</div>` : ''}
    <div class="rx-list">${list}</div>` : `<p class="tk-empty">No ${nn}s yet. Your first one shows up here when you finish.</p>`}
  </div>`);
  el.querySelector('[data-close]').onclick = closeAll;
  el.querySelectorAll('[data-ht]').forEach(b => b.onclick = () => { if (settings.type === b.dataset.ht) return; settings.type = b.dataset.ht; saveSettings(); haptic('light'); openHistory(); renderCard(); });
  el.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => { const r = await files.read(b.dataset.id); delete document.body.dataset.tkFrom; if (r) showSummary(r, false); else toast('Could not open that activity'); });
}

/* ---------- Train tab card ---------- */
async function renderCard() {
  const el = document.getElementById('runcard'); if (!el) return; applyAccent();
  const idx = await index(), now = new Date(), dw = (now.getDay() + 6) % 7, mon = new Date(now); mon.setHours(0, 0, 0, 0); mon.setDate(now.getDate() - dw);
  const type = settings.type || 'run', T = TYPES[type], live = A && A.state !== 'done', indoor = indoorSel();
  const mine = idx.filter(a => (a.type || 'run') === type);
  const wk = mine.filter(a => a.start >= mon.getTime()), lw = mine.filter(a => a.start >= mon.getTime() - 7 * 864e5 && a.start < mon.getTime());
  const dist = wk.reduce((s, a) => s + a.dist, 0), mov = wk.reduce((s, a) => s + (a.moving || 0), 0), ldist = lw.reduce((s, a) => s + a.dist, 0);
  const per = [0, 0, 0, 0, 0, 0, 0]; wk.forEach(a => { per[(new Date(a.start).getDay() + 6) % 7] += a.dist; });
  const hi = Math.max(...per, 1), DL = 'MTWTFSS';
  const bars = per.map((v, i) => `<div class="rx-db${i === dw ? ' on' : ''}${v ? ' has' : ''}"><s><i style="height:${v ? Math.max(10, Math.round(v / hi * 100)) : 0}%"></i></s><span>${DL[i]}</span></div>`).join('');
  const nn = type === 'bike' ? 'rides' : type === 'walk' ? 'walks' : 'runs';
  const g = { ...goalDefaults(), ...(settings.goal || {}) }, hasGoal = settings.mode === 'goal' && (g.kind === 'time' || (g.kind === 'dist' && !indoor));
  const goalTxt = hasGoal ? goalLabel(g, type).join(' ') : 'Just go';
  const last = mine.find(a => a.preview && a.preview.length > 1);
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const vsLast = ldist > 0 ? Math.min(1, dist / ldist) : (dist > 0 ? 1 : 0);
  const prev = indoor
    ? `<div class="rx-prev in"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17h13l3-9M7 17l-2 3M17 17l2 3M14 8h6"/></svg><b>Indoor ${T.n.toLowerCase()}</b><small>No GPS. Time is tracked live and you add your treadmill distance at the end.</small></div>`
    : `<div class="rx-prev">${last ? `${routeSVG(last.preview, 320, 120)}<span class="rx-pl">Last route · ${esc(last.name)}</span>` : '<span class="rx-pin" aria-hidden="true"></span><span class="rx-pl">Your route draws here as you go</span>'}</div>`;
  el.innerHTML = `<div class="rx-home">
      <div class="rx-hd"><div class="rx-env" role="radiogroup" aria-label="Where" style="--i:${indoor ? 1 : 0}"><i class="ind" aria-hidden="true"></i><button role="radio" data-env="out" aria-pressed="${!indoor}" ${live ? 'disabled' : ''}>Outdoor</button><button role="radio" data-env="in" aria-pressed="${indoor}" ${live ? 'disabled' : ''}>Indoor</button></div>
        <span class="rx-gps" id="rxGps"${indoor ? ' hidden' : ''}><i></i><span>Checking GPS</span></span></div>
      ${prev}
      <div class="rx-opts">
        <div class="rx-types" role="radiogroup" aria-label="Activity type">${Object.keys(TYPES).map(k => `<button role="radio" data-frt="${k}" aria-pressed="${type === k}" aria-label="${k === 'bike' ? 'Ride' : TYPES[k].n}" ${live ? 'disabled' : ''}>${ICON[k]}</button>`).join('')}</div>
        ${live ? '' : `<button class="rx-goal" id="tkGoal"><span>Goal</span><b>${esc(goalTxt)}</b>${CHEV}</button>`}
        <button class="rx-gear" id="tkOpt" aria-label="Run settings">${IC.gear}</button>
      </div>
      <button class="rx-start${live ? ' live' : ''}" id="tkGo">${live ? '<span class="rc-dot" aria-hidden="true"></span>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.6-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z"/></svg>'}<b>${live ? 'Back to your ' + TYPES[A.type].n.toLowerCase() : `Start ${T.verb.toLowerCase()}`}</b></button>
      <div class="rx-wk">
        <div class="rx-wh"><span>This week</span>${mine.length ? '<button id="tkAll">History</button>' : ''}</div>
        <div class="rx-wrow"><div class="rx-wbig"><b>${fmtD(dist)}</b><small>${UL()}</small></div><div class="rx-wmeta"><span><b>${wk.length}</b> ${wk.length === 1 ? nn.slice(0, -1) : nn}</span><span><b>${fmtT(mov)}</b> time</span></div></div>
        ${ldist > 0 ? `<div class="rx-vs"><div class="rx-vsb"><i style="transform:scaleX(${vsLast.toFixed(3)})"></i></div><small>${dist >= ldist ? `Past last week’s ${fmtD(ldist)} ${UL()}` : `${fmtD(ldist - dist)} ${UL()} to match last week`}</small></div>` : ''}
        <div class="rx-days" aria-hidden="true">${bars}</div>
      </div>
      ${mine.length ? `<div class="rx-recent"><div class="rx-wh"><span>Recent ${nn}</span></div>${mine.slice(0, 3).map(a => `<button class="rx-row" data-tkid="${esc(a.id)}"><span class="rx-th">${a.preview && a.preview.length > 1 ? routeSVG(a.preview, 44, 44) : ICON[a.type] || ICON.run}</span><span class="rx-rt"><b>${esc(a.name)}</b><small>${new Date(a.start).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}${a.dist > 0 ? ` · ${rateStr(a.type || 'run', a.moving, a.dist)} ${rateUnit(a.type || 'run')}` : ''}</small></span><span class="rx-rd"><b>${a.dist > 0 ? fmtD(a.dist) : fmtT(a.moving)}</b><small>${a.dist > 0 ? UL() : ''}</small></span></button>`).join('')}</div>`
        : `<p class="rx-empty">Your ${nn} show up here after you finish one.</p>`}
    </div>`;
  const gb = el.querySelector('#tkGoal'); if (gb) gb.onclick = openGoal;
  el.querySelector('#tkOpt').onclick = () => openOptions();
  el.querySelector('#tkGo').onclick = async () => {
    if (live) return openRecorder();
    if (settings.mode !== 'goal' || !settings.goal || !['dist', 'time'].includes(settings.goal.kind) || (indoor && settings.goal.kind === 'dist')) settings.mode = 'quick';
    await openRecorder();
    if (ui === 'setup' && !A) countdown();
  };
  const all = el.querySelector('#tkAll'); if (all) all.onclick = () => openHistory();
  el.querySelectorAll('[data-frt]').forEach(b => b.onclick = () => { if (live || settings.type === b.dataset.frt) return; settings.type = b.dataset.frt; saveSettings(); haptic('light'); renderCard(); });
  el.querySelectorAll('[data-env]').forEach(b => b.onclick = () => { if (live || settings.env === b.dataset.env) return; settings.env = b.dataset.env; saveSettings(); haptic('light'); renderCard(); });
  el.querySelectorAll('[data-tkid]').forEach(b => b.onclick = async () => { const r = await files.read(b.dataset.tkid); if (r) { document.body.dataset.tkFrom = 'card'; showSummary(r, false); } });
  /* GPS status: the real signal while the tracker is open, otherwise whether location is allowed */
  if (!indoor) locationState().then(st => { const c = el.querySelector('#rxGps'); if (!c) return; const lv = gpsFix && nowMs() - (gpsFix.t || 0) < 30000 ? sigLevel(gpsFix.acc) : -1;
    const okS = lv >= 2 || (lv < 0 && st === 'granted'); c.className = 'rx-gps ' + (okS ? 'ok' : st === 'denied' ? 'off' : 'wait');
    c.querySelector('span').textContent = lv >= 0 ? sigText(lv) : st === 'granted' ? 'GPS ready' : st === 'denied' ? 'Location off' : 'Location needed'; }).catch(() => {});
}

function openGoal() {
  const d = document.createElement('div'); d.className = 'tk-confirm pm-sheetwrap rg';
  const type = settings.type;
  settings.goal = { ...goalDefaults(), ...(settings.goal || {}) };
  if (settings.goal.kind !== 'time') settings.goal.kind = 'dist';
  let pick = settings.mode === 'goal' ? settings.goal.kind : 'none';
  const draw = () => {
    const G = settings.goal, [v, u] = pick === 'none' ? ['', ''] : goalLabel({ ...G, kind: pick }, type);
    d.innerHTML = `<div class="pm-sheet" role="dialog" aria-modal="true" aria-label="Goal"><i class="grab" aria-hidden="true"></i>
      <h3>Goal</h3>
      <div class="rg-opts" role="radiogroup">${[['none', 'Just go'], ['dist', 'Distance'], ['time', 'Time']].filter(x => !(indoorSel() && x[0] === 'dist')).map(([k, n]) => `<button role="radio" data-gp="${k}" aria-pressed="${pick === k}">${n}</button>`).join('')}</div>
      ${pick === 'none' ? '<p class="rg-note">No target. Press start and go.</p>' : `<div class="rg-step"><button data-gs="-1" aria-label="Less">−</button><div aria-live="polite"><b>${v}</b><span>${u}</span></div><button data-gs="1" aria-label="More">+</button></div>`}
      <button class="tk-btn p" data-done>Done</button></div>`;
    d.querySelectorAll('[data-gp]').forEach(b => b.onclick = () => { pick = b.dataset.gp; haptic('light'); draw(); });
    d.querySelectorAll('[data-gs]').forEach(b => b.onclick = () => {
      const G = settings.goal, k = pick, st = +b.dataset.gs;
      if (k === 'dist') G.dist = Math.min(200, Math.max(0.5, Math.round((G.dist + st * 0.5) * 10) / 10));
      else G.time = Math.min(600, Math.max(5, G.time + st * 5));
      haptic('light'); draw();
    });
    d.querySelector('[data-done]').onclick = close;
  };
  const close = () => { if (pick === 'none') settings.mode = 'quick'; else { settings.mode = 'goal'; settings.goal.kind = pick; } saveSettings(); d.remove(); renderCard(); };
  d.onclick = e => { if (e.target === d) close(); };
  draw(); document.body.appendChild(d);
}

async function saveSettings() { await store.set(K.settings, settings); }

/* ---------- startup: restore an activity that was in progress ---------- */
async function boot() {
  settings = { ...settings, ...((await store.get(K.settings)) || {}) }; settings.voice = false; applyAccent();
  /* follow colour and skin changes live */
  try { new MutationObserver(() => { const k = JSON.stringify(ACC); applyAccent(); if (JSON.stringify(ACC) !== k) { renderCard(); if (map && A && ui === 'rec') rebuildRoute(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-skin'] }); } catch (_) {}
  const saved = await store.get(K.active);
  if (saved && saved.v === 1 && saved.state !== 'done') {
    A = saved; rawBuf = [];
    if (A.state === 'rec') { A.lastRaw = null; A.newSeg = true; }  // don't draw a straight line across any gap
    setInterval(persist, 5000);
    await openRecorder();
    toast(`${TYPES[A.type].n} restored · ${fmtD(A.dist)} ${UL()}`);
  } else if (saved && saved.state === 'done') {
    A = saved; await autoSave(buildRecord(saved));
  }
  renderCard();
  try {
    if (APP()) APP().addListener('appStateChange', ({ isActive }) => { if (!isActive) persist(); else if (ui === 'rec' && A) { drawRoute(false, true); tick(); } });
  } catch (_) {}
  clearInterval(tickIv); tickIv = setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
}

/* Live Activity (Lock Screen + Dynamic Island): what the main app shows while an activity is going */
function liveState() {
  if (!A || A.state === 'done' || demo) return null;
  const on = A.state === 'rec' && !!A.segStart, mv = movingMs();
  return {
    mode: A.type, title: nameFor(A.type, A.startedAt),
    detail: A.dist > 20 ? `${rateStr(A.type, mv, A.dist)} ${rateUnit(A.type)} avg ${rateLbl(A.type)}` : '',
    clockStart: on ? Math.round((A.segStart - A.movingMs) / 1000) : null, clockText: on ? '' : fmtT(mv),
    distance: fmtD(A.dist), unit: UL(), paused: !on,
    pace: A.dist > 20 ? rateStr(A.type, mv, A.dist) : (TYPES[A.type].pace ? '–:––' : '0.0'), paceUnit: rateUnit(A.type), paceLabel: TYPES[A.type].pace ? 'Avg pace' : 'Avg speed',
    countdownLabel: A.state === 'auto' ? 'Auto-paused' : ''
  };
}
/* heart rate from a connected sensor or watch: call DialedTracker.heartRate(bpm) while recording */
function heartRate(bpm) {
  if (!A || A.state === 'done' || !(bpm > 25 && bpm < 240)) return;
  A.hr = bpm; A.hrAt = nowMs();
  if (A.state === 'rec') { A.hrN = (A.hrN || 0) + 1; A.hrSum = (A.hrSum || 0) + bpm; A.hrMax = Math.max(A.hrMax || 0, bpm); }
}
/* ---------- Apple Watch (native plugin "DialedWatch") ---------- */
const WATCH = () => { try { const C = window.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.DialedWatch ? C.Plugins.DialedWatch : null; } catch (_) { return null; } };
let watchSub = false, watchAt = 0;
function watchListen() {
  const W = WATCH(); if (!W || watchSub) return; watchSub = true;
  try {
    W.addListener('heartRate', d => heartRate(+d.bpm));
    W.addListener('command', d => watchCmd(d && d.cmd));
    W.addListener('watchState', d => { if (A && d && d.state === 'started') { A.watchOn = true; persist(); } });
  } catch (_) {}
}
async function watchStart() {
  const W = WATCH(); if (!W || settings.watch === false || !A) return;
  watchListen();
  try { const r = await W.start({ type: A.type }); if (A && r && r.started) { A.watchOn = true; persist(); } } catch (_) {}
}
/* buttons pressed on the watch */
function watchCmd(c) {
  if (!A || A.state === 'done') return;
  if (c === 'pause' && A.state !== 'pause') pauseActivity();
  else if (c === 'resume' && A.state === 'pause') resumeActivity();
  else if (c === 'end') finishActivity();
}
function watchSay(cmd) { const W = WATCH(); if (W && A && A.watchOn) { try { W.command({ cmd }); } catch (_) {} } }
function watchSend() {
  const W = WATCH(); if (!W || !A || !A.watchOn || A.state === 'done' || nowMs() - watchAt < 2000) return; watchAt = nowMs();
  try { W.update({ dist: fmtD(A.dist), unit: UL(), time: fmtT(movingMs()), pace: rateFromMps(A.type, curMps()), paceLbl: TYPES[A.type].pace ? 'Pace' : 'Speed', state: A.state, type: A.type }); } catch (_) {}
}
/* Lock Screen / Dynamic Island buttons */
const livePause = () => { if (A && A.state === 'rec') pauseActivity(true); };
const liveResume = () => { if (A && (A.state === 'pause' || A.state === 'auto')) resumeActivity(); };
window.DialedTracker = { renderCard, open: openRecorder, history: openHistory, liveState, heartRate, pause: livePause, resume: liveResume, _debug: { get A() { return A; }, onFix, hav } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
setTimeout(xpSync, 1500);
})();

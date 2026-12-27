/* =====================================================================
   DIALED sound + haptics: one engine, one sonic family.
   DSound.play('primary') plays the sound for that category and the matching haptic.
   - Local files (www/sfx/*.m4a), decoded once into memory: instant playback, no network after load.
   - iOS: the audio session is set to "ambient", so DIALED never stops Spotify / Apple Music /
     podcasts and stays silent when the ring/silent switch is off.
   - One shared output with a gentle limiter, per-category volume, and anti-spam timing.
   - Preferences: interface sounds, achievement sounds, haptics, volume (saved).
   ===================================================================== */
(function () {
  'use strict';
  const LS = (k, d) => { try { const v = localStorage.getItem('cut_' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const SS = (k, v) => { try { localStorage.setItem('cut_' + k, JSON.stringify(v)); } catch (_) {} };

  /* category: [kind, gain, haptic, min ms between plays]
     kind 'ui' follows "Interface sounds", 'ach' follows "Achievement sounds" */
  const CAT = {
    tap:           ['ui', .55, 'light',     70],
    primary:       ['ui', .75, 'medium',    90],
    nav:           ['ui', .50, 'selection', 60],
    select:        ['ui', .60, 'selection', 50],
    toggle_on:     ['ui', .60, 'selection', 120],
    toggle_off:    ['ui', .55, 'selection', 120],
    modal_open:    ['ui', .45, null,        200],
    modal_close:   ['ui', .45, null,        200],
    error:         ['ui', .70, 'error',     400],
    set_done:      ['ach', .80, 'medium',   250],
    meal_logged:   ['ach', .80, 'success',  400],
    workout_start: ['ach', .85, 'medium',   800],
    run_start:     ['ach', .85, 'medium',   800],
    workout_done:  ['ach', .90, 'success',  1500],
    run_done:      ['ach', .90, 'success',  1500],
    goal:          ['ach', .85, 'success',  1200],
    pr:            ['ach', .90, 'record',   1500],
    sub_on:        ['ach', .90, 'success',  3000],
    enter:         ['ach', .90, null,       3000]
  };
  const pref = {
    get ui() { return LS('snd', true) && LS('sndUI', true); },
    get ach() { return LS('snd', true) && LS('sndAch', true); },
    get hap() { return LS('vib', true); },
    get vol() { const v = +LS('sndVol', 0.6); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.6; }
  };

  let ac = null, out = null, lim = null, loaded = false, loading = null;
  const bufs = {}, last = {}; let lastAny = 0, lastAch = 0;

  const ctx = () => {
    if (ac) return ac;
    try {
      // iOS 16.4+: mix with other apps' audio and respect the silent switch
      if (navigator.audioSession) { try { navigator.audioSession.type = 'ambient'; } catch (_) {} }
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ac = new C({ latencyHint: 'interactive' });
      lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 4; lim.ratio.value = 8; lim.attack.value = .002; lim.release.value = .12;
      out = ac.createGain(); out.gain.value = pref.vol; out.connect(lim).connect(ac.destination);
    } catch (_) { ac = null; }
    return ac;
  };
  const load = () => {
    if (loaded || loading) return loading;
    const c = ctx(); if (!c) return null;
    loading = Promise.all(Object.keys(CAT).map(k =>
      fetch('sfx/' + k + '.m4a').then(r => r.ok ? r : fetch('sfx/' + k + '.mp3')).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
        .then(a => new Promise((res, rej) => c.decodeAudioData(a, res, rej)))
        .then(b => { bufs[k] = b; }).catch(() => {})
    )).then(() => { loaded = true; });
    return loading;
  };
  /* unlock + preload on the first touch (browsers only allow audio after a gesture) */
  const unlock = () => { const c = ctx(); if (!c) return; if (c.state === 'suspended') c.resume().catch(() => {}); load(); };
  ['pointerdown', 'touchstart', 'keydown'].forEach(e => document.addEventListener(e, unlock, { capture: true, passive: true }));
  /* calls, Siri, backgrounding: let the system have the audio, come back quietly */
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); });

  const haptic = kind => {
    if (!kind || !pref.hap) return;
    try {
      const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics;
      const native = H && Capacitor.isNativePlatform && Capacitor.isNativePlatform();
      if (native) {
        if (kind === 'light') return H.impact({ style: 'LIGHT' });
        if (kind === 'medium') return H.impact({ style: 'MEDIUM' });
        if (kind === 'selection') return H.selectionStart ? H.selectionStart().then(() => H.selectionChanged()).then(() => H.selectionEnd()).catch(() => H.impact({ style: 'LIGHT' })) : H.impact({ style: 'LIGHT' });
        if (kind === 'success') return H.notification({ type: 'SUCCESS' });
        if (kind === 'error') return H.notification({ type: 'WARNING' });
        if (kind === 'record') { H.impact({ style: 'MEDIUM' }); setTimeout(() => H.impact({ style: 'LIGHT' }), 110); setTimeout(() => H.notification({ type: 'SUCCESS' }), 240); return; }
      } else if (navigator.vibrate) {
        navigator.vibrate({ light: 8, medium: 14, selection: 5, success: [12, 40, 18], error: [10, 50, 10], record: [14, 60, 10, 40, 22] }[kind] || 8);
      }
    } catch (_) {}
  };

  const play = (k, opt) => {
    const c = CAT[k]; if (!c) return false;
    const now = performance.now();
    // anti-spam: same sound too soon, any UI sound within 60 ms, or a UI tick right after an achievement
    if (now - (last[k] || 0) < c[3]) return false;
    if (c[0] === 'ui' && (now - lastAny < 60 || now - lastAch < 350)) return false;
    last[k] = now; lastAny = now; if (c[0] === 'ach') lastAch = now;
    try { window.DSound && DSound._log && DSound._log(k); } catch (_) {}
    if (!(opt && opt.noHaptic)) haptic(c[2]);
    if (!(c[0] === 'ui' ? pref.ui : pref.ach) && !(opt && opt.preview)) return true;
    const a = ctx(); if (!a) return true;
    if (a.state === 'suspended') a.resume().catch(() => {});
    const b = bufs[k]; if (!b) { load(); return true; }
    try {
      const s = a.createBufferSource(), g = a.createGain();
      s.buffer = b; g.gain.value = c[1]; out.gain.value = pref.vol;
      s.connect(g).connect(out); s.start(a.currentTime + .002);
    } catch (_) {}
    return true;
  };

  window.DSound = { play, haptic, load, CAT, setVol: v => { SS('sndVol', v); if (out) out.gain.value = pref.vol; }, pref };

  /* ---------- automatic wiring (no per-button code) ---------- */
  const PRIMARY = '.btn.p,.gwgo,.fdlogbtn,.fdlog.p,.fdgo.p,.fdacts button.p,.fdopt2.p,.mpgo2.p,.rn-go,.flpill.g,#runcard .rx-start,.tk-btn.p,#trk .dl-b.pause,#trk .dl-b.go';
  document.addEventListener('pointerdown', e => {
    const t = e.target; if (!t || !t.closest) return;
    const el = t.closest('button,[role=button],[role=tab],label.srow,a.btn'); if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    // these have their own, more meaningful sound when they act
    if (el.matches('.txf-cta,.tx-go,#trk [data-start],#trk .ps-start,#trk [data-finish],[data-fdpickl],[data-fdlog]')) return;
    if (el.closest('nav') && el.matches('[data-t]')) return play('nav');
    if (el.closest('.cseg,[role=tablist],[role=radiogroup],.seg,.seg2') || el.matches('[role=tab],[role=radio],[aria-pressed]')) return play('select');
    if (el.matches('label.srow')) return; // toggles play on change
    if (el.matches(PRIMARY)) return play('primary');
    play('tap');
  }, { capture: true, passive: true });
  /* workout and run moments (their screens already give their own haptics, so sound only) */
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest && e.target.closest('.tx-go,.txf-cta,#trk [data-start],#trk .ps-start'); if (!el || el.disabled) return;
    const txt = (el.textContent || '').trim();
    if (el.matches('.tx-go')) return play(/^Start/i.test(txt) ? 'workout_start' : 'primary', { noHaptic: true });
    if (el.matches('.txf-cta')) return play(/complete set|log set|done/i.test(txt) ? 'set_done' : 'primary', { noHaptic: true });
    play('run_start', { noHaptic: true });
  }, true);
  /* switches in settings and elsewhere */
  document.addEventListener('change', e => {
    const t = e.target; if (!t || t.type !== 'checkbox') return;
    if (t.closest('#exlist,.fdgi')) return play(t.checked ? 'select' : 'toggle_off', { noHaptic: false });
    play(t.checked ? 'toggle_on' : 'toggle_off');
  }, true);
  /* sheets and full-screen panels opening / closing */
  const SHEETS = '#sheet,#msheet,#setsheet,#plansheet,#mpsheet,.pm-sheetwrap,.cxs,.fin,#fin';
  try {
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'attributes') {
          const el = m.target; if (!el.matches || !el.matches(SHEETS)) continue;
          const was = m.oldValue;
          if (m.attributeName === 'hidden') play(el.hidden ? 'modal_close' : 'modal_open');
          else if (m.attributeName === 'class') { const o = /\b(on|open)\b/.test(was || ''), n = /\b(on|open)\b/.test(el.className); if (o !== n) play(n ? 'modal_open' : 'modal_close'); }
        }
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'], attributeOldValue: true });
  } catch (_) {}
})();

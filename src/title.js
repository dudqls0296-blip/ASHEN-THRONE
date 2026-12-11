/* Title screen + sound — "press any key", a game-style menu, the theme, UI sounds.
   Music only ever starts after a key press / tap, and the toggle is remembered. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const store = {
  get() { try { return localStorage.getItem('ashen-sound'); } catch (_) { return null; } },
  set(v) { try { localStorage.setItem('ashen-sound', v); } catch (_) {} },
};

/* ── synthesized UI sounds: a dry metallic tick to move, a struck-steel thud to confirm ── */
let ctx = null, bus = null;
function audio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC(); bus = ctx.createGain(); bus.gain.value = .55; bus.connect(ctx.destination);
  return ctx;
}
function noise(c, dur) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b; return n;
}
function env(c, g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
const sfx = {
  move() {
    const c = audio(); if (!c || !sound.on) return; const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(1650, t); o.frequency.exponentialRampToValueAtTime(950, t + .06);
    env(c, g, t, .05, .003, .07); o.connect(g).connect(bus); o.start(t); o.stop(t + .1);
    const n = noise(c, .04), f = c.createBiquadFilter(), gn = c.createGain(); f.type = 'highpass'; f.frequency.value = 4200;
    env(c, gn, t, .025, .002, .03); n.connect(f).connect(gn).connect(bus); n.start(t);
  },
  ok(strong = true) {
    const c = audio(); if (!c || !sound.on) return; const t = c.currentTime;
    // low body
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(strong ? 120 : 160, t); o.frequency.exponentialRampToValueAtTime(48, t + .35);
    env(c, g, t, strong ? .35 : .16, .005, .4); o.connect(g).connect(bus); o.start(t); o.stop(t + .5);
    // steel ring
    [523, 787, 1244].forEach((fq, i) => {
      const r = c.createOscillator(), rg = c.createGain(); r.type = 'sine'; r.frequency.value = fq * (strong ? 1 : 1.5);
      env(c, rg, t, (strong ? .05 : .025) / (i + 1), .004, strong ? 1.3 : .5); r.connect(rg).connect(bus); r.start(t); r.stop(t + 1.5);
    });
    // breath of air
    const n = noise(c, .5), f = c.createBiquadFilter(), gn = c.createGain(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .7;
    env(c, gn, t, strong ? .06 : .03, .02, .35); n.connect(f).connect(gn).connect(bus); n.start(t);
  },
};

/* ── theme music ── */
const music = new Audio('assets/audio/title-theme.mp3');
music.loop = true; music.preload = 'none'; music.volume = 0;
let target = 0, raf = 0;
function fadeTo(v, ms = 1200) {
  target = v; cancelAnimationFrame(raf);
  const from = music.volume, to = v, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms); music.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k < 1) raf = requestAnimationFrame(step); else if (to === 0) music.pause();
  };
  if (v > 0 && music.paused) music.play().catch(() => {});
  raf = requestAnimationFrame(step);
}
let heroInView = true, modalOpen = false, started = false, startedAt = 0;
const level = () => (!sound.on || !started || modalOpen || document.hidden) ? 0 : heroInView ? .5 : .22;
const sync = () => fadeTo(level(), 900);

const sound = {
  on: store.get() !== '0',
  set(v, silent) {
    this.on = v; if (!silent) store.set(v ? '1' : '0');
    const b = $('#xSound'); b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', v ? '사운드 끄기' : '사운드 켜기'); b.classList.toggle('is-on', v);
    if (silent) return;
    if (v) { audio()?.resume(); sfx.move(); }
    sync();
  },
};

/* ── press any key → menu ── */
const hero = $('#hero'), press = $('#xPress'), menu = $('#xMenu');
const items = $$('#xMenu button');
let sel = 0;
function select(i, quiet) {
  sel = (i + items.length) % items.length;
  items.forEach((b, k) => b.classList.toggle('is-sel', k === sel));
  if (!quiet) sfx.move();
}
function activate(b) {
  sfx.ok(true);
  const go = b.dataset.go; if (go) document.querySelector(go)?.scrollIntoView({ behavior: 'smooth' });
}
function start(withSound) {
  if (started) return; started = true; startedAt = performance.now();
  hero.classList.add('is-started');
  if (withSound) { audio()?.resume(); sfx.ok(true); }
  sync();
}
function revealQuietly() { hero.classList.add('is-started'); }

export function initTitle() {
  if (!hero || !menu) return;
  sound.set(sound.on, true);
  const first = e => {
    if (started) return;
    if (e.target.closest && e.target.closest('#navbar, .x-modal, #lightbox')) return;
    start(true);
  };
  addEventListener('keydown', first);
  addEventListener('pointerdown', first);

  items.forEach((b, i) => {
    b.addEventListener('pointerenter', () => { if (sel !== i) select(i); });
    b.addEventListener('focus', () => { if (sel !== i) select(i, true); });
    b.addEventListener('click', e => { if (performance.now() - startedAt < 500) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    b.addEventListener('click', () => activate(b));
  });
  addEventListener('keydown', e => {
    if (!started || !heroInView || e.altKey || e.metaKey || e.ctrlKey) return;
    if (document.querySelector('.x-modal:not([hidden]), #lightbox.active')) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); select(sel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(sel - 1); }
    else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button, a, input'))) { e.preventDefault(); items[sel].click(); }
  });

  $('#xSound').addEventListener('click', () => { if (!started) start(false); sound.set(!sound.on); });

  new IntersectionObserver(([e]) => { heroInView = e.intersectionRatio > .35; if (!heroInView) revealQuietly(); sync(); }, { threshold: [0, .35, 1] }).observe(hero);
  const modal = $('#xModal');
  if (modal) new MutationObserver(() => { modalOpen = !modal.hidden; sync(); }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', sync);

  // the rest of the page speaks the same language: tick on hover, struck steel on press
  let last = 0;
  const tick = () => { const n = performance.now(); if (n - last > 70) { last = n; sfx.move(); } };
  $$('.stage-link, .x-slot, .x-phase-btn, .x-mech-list button, .x-gal-thumbs button, .nav-links a, .x-chip, .hero-blade, .x-studio-hit').forEach(el => {
    el.addEventListener('pointerenter', tick);
    el.addEventListener('click', () => sfx.ok(false));
  });

  // portfolio link appears only once a real address is filled in
  const pf = $('#portfolioBtn'); if (pf && pf.dataset.url) { pf.href = pf.dataset.url; pf.hidden = false; }
}

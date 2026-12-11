/* Launch-site behaviours: feature clips that play only while on screen, and the media filter. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// feature clips: load and play when the block scrolls in, pause when it leaves
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clips = $$('.x-feat video, .cine video');
if (!reduce) {
  const io = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting && (!v.closest('.x-swap') || v.classList.contains('is-on'))) { if (v.preload === 'none') v.preload = 'auto'; v.play().catch(() => {}); }
    else v.pause();
  }), { threshold: .25 });
  clips.forEach(v => io.observe(v));
}

// media: tabs filter the grid
const grid = $('#mediaGrid');
if (grid) {
  const tabs = $$('.x-tabs button');
  tabs.forEach(t => t.addEventListener('click', () => {
    const f = t.dataset.filter;
    tabs.forEach(x => { const on = x === t; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', on); });
    grid.dataset.filter = f;
    $$('.x-m', grid).forEach(li => { li.hidden = !(f === 'all' || li.dataset.cat === f); });
  }));
}

// nav gains a solid backdrop once the hero is behind us
const nav = $('#navbar');
if (nav) addEventListener('scroll', () => nav.classList.toggle('is-solid', scrollY > innerHeight * .6), { passive: true });

// scroll reveal: each block rises once as it enters
const rvs = $$('.rv');
if (reduce || !('IntersectionObserver' in window)) rvs.forEach(el => el.classList.add('is-in'));
else {
  const rio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); rio.unobserve(e.target); } }), { threshold: .15, rootMargin: '0px 0px -8% 0px' });
  rvs.forEach(el => rio.observe(el));
}

// drifting ash and a few embers over the whole page
(() => {
  const c = $('#ashCanvas'); if (!c || reduce) return;
  const g = c.getContext('2d'); let w, h, dpr;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr; };
  size(); addEventListener('resize', size);
  const N = innerWidth < 700 ? 26 : 54;
  const P = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 1.8, s: .00012 + Math.random() * .00035, d: (Math.random() - .5) * .00012, ember: Math.random() < .22, t: Math.random() * 6.28 }));
  let last = performance.now();
  const tick = now => {
    const dt = Math.min(50, now - last); last = now;
    g.clearRect(0, 0, w, h);
    for (const p of P) {
      p.y -= p.s * dt * (p.ember ? 1.6 : 1); p.x += p.d * dt + Math.sin((p.t += .0008 * dt)) * .00008 * dt;
      if (p.y < -.02) { p.y = 1.02; p.x = Math.random(); }
      const a = p.ember ? .55 + .35 * Math.sin(p.t * 3) : .22;
      g.beginPath(); g.arc(p.x * w, p.y * h, p.r * dpr, 0, 6.283);
      g.fillStyle = p.ember ? `rgba(240,130,60,${a})` : `rgba(200,190,175,${a})`;
      if (p.ember) { g.shadowColor = 'rgba(255,120,40,.8)'; g.shadowBlur = 8 * dpr; } else g.shadowBlur = 0;
      g.fill();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();

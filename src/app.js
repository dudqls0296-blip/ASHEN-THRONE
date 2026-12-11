import { Reliquary } from './viewer.js';
import { Studio } from './studio.js';
import './launch.js';
import { initBossFire } from './fire.js';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const body = document.body;

/* rotating loading tips, like the game's own loading screen */
(() => {
  const tip = $('#preloaderTip'); if (!tip) return;
  const tips = ['TIP — 가드를 올린 직후 0.25초, 그 찰나에 들어온 검격은 튕겨낼 수 있다.',
    'TIP — 스태미나를 바닥까지 쓰면 1.2초 동안 아무것도 할 수 없다.',
    'TIP — 심연의 기사는 체력이 절반 아래로 떨어지면 각성한다.',
    'TIP — 모닥불에서 쉬면 불씨 플라스크가 다시 채워진다.'];
  let i = 0;
  const t = setInterval(() => { if (!document.body.contains(tip)) return clearInterval(t); i = (i + 1) % tips.length; tip.style.opacity = 0; setTimeout(() => { tip.textContent = tips[i]; tip.style.opacity = .8; }, 300); }, 2200);
  tip.style.transition = 'opacity .3s';
})();

/* ── boss phases ── */
const boss = $('#boss');
let phase = 1, viewer = null, relic = 'wanderer';
function setPhase(n) {
  if (n === phase) return; phase = n; boss.dataset.phase = n;
  $$('.x-phase-btn').forEach(b => { const on = +b.dataset.phase === n; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
  $$('#boss [data-art]').forEach(i => i.classList.toggle('is-on', +i.dataset.art === n));
  $$('#boss [data-act]').forEach(p => { p.hidden = +p.dataset.act !== n; });
  $$('#boss video[data-art]').forEach(v => { if (+v.dataset.art === n) { v.currentTime = 0; v.play().catch(() => {}); } });
  viewer?.setPhase(n); syncControls();
}
$$('.x-phase-btn').forEach(b => b.addEventListener('click', () => setPhase(+b.dataset.phase)));

/* ── trailer modal ── */
const modal = $('#xModal'), mv = $('#xModalVideo');
$$('[data-trailer]').forEach(b => b.addEventListener('click', () => { modal.hidden = false; body.style.overflow = 'hidden'; mv.currentTime = 0; mv.play().catch(() => {}); }));
const closeModal = () => { if (modal.hidden) return; mv.pause(); modal.hidden = true; body.style.overflow = ''; };
$$('[data-xclose]').forEach(b => b.addEventListener('click', closeModal));
modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

/* ── 3D relic vault ── */
const vault = $('#vault'), status = $('#relicStatus'), controls = $('#relicControls');
function syncControls() {
  if (relic === 'wanderer') controls.innerHTML = [['Combat_Stance', 'STANCE'], ['Triple_Combo_Attack', 'COMBO'], ['Walking', 'WALK']].map(([a, l], i) => `<button type="button" class="x-chip${i ? '' : ' is-on'}" data-anim="${a}">${l}</button>`).join('');
  else if (relic === 'greatsword') controls.innerHTML = '';
  else controls.innerHTML = `<button type="button" class="x-chip${phase === 1 ? ' is-on' : ''}" data-phase="1">PHASE I</button><button type="button" class="x-chip fire${phase === 2 ? ' is-on' : ''}" data-phase="2">PHASE II</button>`;
}
controls.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.anim) { $$('button', controls).forEach(x => x.classList.toggle('is-on', x === b)); viewer?.motion(b.dataset.anim); }
  if (b.dataset.phase) setPhase(+b.dataset.phase);
});
async function showRelic(key) {
  relic = key; syncControls();
  $$('.x-relic').forEach(b => b.classList.toggle('is-on', b.dataset.relic === key));
  await viewer?.show(key);
}
function openVault(key) {
  vault.hidden = false; body.style.overflow = 'hidden';
  if (!viewer) {
    try { viewer = new Reliquary($('#relicCanvas'), { onStatus: s => { status.textContent = s === 'error' ? 'FAILED TO LOAD' : 'LOADING'; status.classList.toggle('is-hidden', s === 'ready'); } }); viewer.setPhase(phase); }
    catch (e) { status.textContent = '3D IS NOT SUPPORTED IN THIS BROWSER'; }
  }
  requestAnimationFrame(() => { viewer?.resize(); showRelic(key); });
}
$$('.x-3d').forEach(b => b.addEventListener('click', () => openVault(b.dataset.relic)));
$$('.x-relic').forEach(b => b.addEventListener('click', () => showRelic(b.dataset.relic)));
const closeVault = () => { if (vault.hidden) return; vault.hidden = true; body.style.overflow = ''; };
$$('[data-vclose]').forEach(b => b.addEventListener('click', closeVault));
addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeVault(); } });

/* ── studio turntable ── */
const ST = {
  abyssSword: { img: 'studio-shadowfang', type: '보스 무기', name: 'SHADOWFANG', desc: '고딕 부조가 새겨진 심연의 기사의 대검. 각성하면 손잡이에서 칼끝까지 불이 번져 오른다.' },
  greatsword: { img: 'studio-greatsword', type: '플레이어 무기', name: 'IRON GREATSWORD', desc: '방랑 기사가 짊어진 유일한 무기. 투박하지만 부러지지 않는다.' },
  boss:       { img: 'studio-boss', type: '보스', name: 'KNIGHT OF THE ABYSS', desc: '침묵한 왕좌를 지키는 마지막 기사. 쓰러질수록 더 뜨겁게 타오른다.' },
  wanderer:   { img: 'studio-wanderer', type: '플레이어', name: 'THE WANDERER', desc: '재 속에서 깨어난 이름 없는 기사. 침묵한 왕좌를 향해 걷는다.' },
};
const stage = $('#studioStage'), poster = $('#studioPoster');
let studio = null, sKey = 'abyssSword';
function studioInfo(k) {
  const d = ST[k];
  $('#studioType').textContent = d.type; $('#studioName').textContent = d.name; $('#studioDesc').textContent = d.desc;
  poster.src = `assets/img/${d.img}.jpg`; poster.alt = d.name;
  $$('.x-slot').forEach(b => { const on = b.dataset.key === k; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
}
async function go3D(k, spin = true) {
  if (!studio) { try { studio = new Studio($('#studioCanvas')); } catch (e) { return; } }
  stage.classList.add('is-loading');
  try { await studio.show(k); } catch (e) { stage.classList.remove('is-loading'); return; }
  stage.classList.remove('is-loading');
  if (k !== sKey) return;
  stage.dataset.mode = '3d';
  if (spin) { studio.play(); $('#studioAuto').classList.add('is-on'); }
}
function selectStudio(k, open3d) {
  sKey = k; studioInfo(k);
  if (open3d || stage.dataset.mode === '3d') go3D(k, true);
  else studio?.load(k).catch(() => {});
}
$('#studioHit').addEventListener('click', () => go3D(sKey, true));
$$('.x-slot').forEach(b => b.addEventListener('click', () => selectStudio(b.dataset.key)));
$('#studioAuto').addEventListener('click', e => { const on = studio?.toggleAuto(); e.currentTarget.classList.toggle('is-on', !!on); });
$('#studioReset').addEventListener('click', () => studio?.reset());
$('#studioBack').addEventListener('click', () => { stage.dataset.mode = 'poster'; });
$$('[data-studio]').forEach(b => b.addEventListener('click', () => {
  (stage.closest('.x-studio') || stage).scrollIntoView({ behavior: 'smooth', block: 'center' });
  selectStudio(b.dataset.studio, true);
}));
// warm up the first model when the section approaches
new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); if (!studio) { try { studio = new Studio($('#studioCanvas')); } catch (_) { return; } } studio.load(sKey).catch(() => {}); }, { rootMargin: '400px' }).observe(stage);

/* ── demo link ── */
const demo = $('#demoBtn');
if (demo && demo.dataset.demoUrl) { demo.href = demo.dataset.demoUrl; demo.hidden = false; }


/* portfolio link appears only once a real address is filled in */
const pf = $('#portfolioBtn'); if (pf && pf.dataset.url) { pf.href = pf.dataset.url; pf.hidden = false; }

initBossFire();

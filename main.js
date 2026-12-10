/**
 * ASHEN THRONE — Main Cinematic Orchestrator (ES Module)
 * Coordinates Lenis inertia scroll, GSAP ScrollTrigger, 3D Gothic Cathedral flight,
 * GLSL Studio 3D Viewers, Hero 70s~88s Bonfire Loop, Boss Phase II Awakening,
 * Combat Pillar Accordion, Unity C# Architecture Tabs, and Theater Mode.
 */

import { AshenCathedralScene } from './three-scene.js';
import { StudioModelViewer } from './three-viewer.js';

const WANDERER_DATA = {
  wanderer: {
    desc: '폐허가 된 발덴무어를 홀로 걷는 무명의 방랑 기사. 수많은 밤을 건너온 흑철 판금 갑주와 무거운 철제 대검은 그가 침묵의 왕좌를 향해 걸어온 유일한 증거다.',
    rows: [
      ['CLASS', 'HEAVY KNIGHT'],
      ['ARMAMENT', 'VALDENMOOR IRON GREATSWORD'],
      ['DOCTRINE', 'JUST-PARRY & COUNTER'],
      ['POISE / MASS', 'HIGH POISE · 14.8 KG'],
    ],
  },
  'sword-basic': {
    desc: '발덴무어 정규 기사단에 제식 지급되던 양손 철제 대검. 화려한 장식을 덜어낸 순수한 흑철 검신과 묵직한 균형감으로 적의 가드를 단숨에 파쇄한다.',
    rows: [
      ['CATEGORY', 'TWO-HANDED GREATSWORD'],
      ['BLADE LENGTH', '158 CM · TEMPERED IRON'],
      ['STAMINA COST', 'LIGHT 18 / HEAVY 34'],
      ['PARRY BONUS', '+65% STAMINA RECOVERY'],
    ],
  },
};

const BOSS_PHASE_DATA = {
  1: {
    state: 'PHASE I · SILENT GUARDIAN',
    hp: '2,000 / 2,000',
    kicker: 'PHASE I — DISCIPLINED SWORDSMANSHIP',
    heading: '정교한 검술과 저스트 패리의 결투',
    copy: '1페이즈의 심연의 기사는 무거운 고딕 부조 대검을 절제된 궤적으로 휘두르며 간격을 지배한다. 전진 횡베기, 롤 캐치 찌르기, 0.7초 지연 엇박을 읽어 저스트 패리로 포이즈 120을 무너뜨리는 것이 공방의 핵심이다.',
  },
  2: {
    state: 'PHASE II · ABYSSAL FLAME AWAKENED',
    hp: '960 / 2,000 · ENRAGED',
    kicker: 'PHASE II — 12-PATTERN FLAME OVERDRIVE',
    heading: '12가지 패턴 폭주와 심연 화염 각성',
    copy: '체력 50% 이하에 도달하면 심연의 기사가 고딕 부조 대검에 심연의 불꽃을 점화한다. 이동·공격 속도 +25%, 공격력 +20%로 각성하며 6연타 광폭화 난무와 공중 잿빛 대파쇄까지 총 12가지 패턴이 전장을 집어삼킨다.',
  },
};

/* ── 0. Lightweight Static 35mm Film Grain Tile (Zero SVG Filter Overhead) ── */
function initFilmGrain() {
  const el = document.querySelector('.cinema-grain');
  if (!el) return;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.random() * 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  el.style.backgroundImage = `url(${c.toDataURL('image/png')})`;
}

/* ── 1. Preloader (Drawn Hairline -> Kindled Logo -> Dissolve) ── */
function runPreloader(onComplete) {
  const preloader = document.getElementById('preloader');
  const bar = document.getElementById('preloaderBar');
  const pct = document.getElementById('preloaderPercent');
  const logo = document.getElementById('preloaderLogo');

  if (!preloader) {
    onComplete();
    return;
  }

  document.body.classList.add('is-locked');
  const start = performance.now();
  const duration = 950;

  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const val = Math.round(eased * 100);

    if (bar) bar.style.width = `${val}%`;
    if (pct) pct.textContent = String(val).padStart(2, '0');
    if (logo && val >= 45) logo.classList.add('is-kindled');

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      setTimeout(() => {
        preloader.classList.add('is-done');
        document.body.classList.remove('is-locked');
        onComplete();
        setTimeout(() => preloader.remove(), 1000);
      }, 220);
    }
  }

  requestAnimationFrame(frame);
}

/* ── 2. Lenis Smooth Inertia Scroll + Scroll Progress Sync ── */
function initLenis(cathedral) {
  const LenisClass = window.Lenis;
  const gsapLib = window.gsap;
  const ScrollTriggerLib = window.ScrollTrigger;

  const updateScrollProgress = (scrollY) => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (cathedral) {
      cathedral.setScrollProgress(scrollY / maxScroll);
    }
    const navbar = document.getElementById('navbar');
    if (navbar) {
      navbar.classList.toggle('is-scrolled', scrollY > 40);
    }
  };

  if (LenisClass) {
    const lenis = new LenisClass({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
    });

    lenis.on('scroll', (e) => {
      updateScrollProgress(e.scroll);
      if (ScrollTriggerLib) ScrollTriggerLib.update();
    });

    if (gsapLib) {
      gsapLib.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      gsapLib.ticker.lagSmoothing(0);
    } else {
      const raf = (time) => {
        lenis.raf(time);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }

    // Intercept anchor clicks for silky Lenis scroll
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        const href = anchor.getAttribute('href');
        if (!href || href === '#') return;
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          lenis.scrollTo(target, { offset: 0 });
        }
      });
    });

    updateScrollProgress(window.scrollY);
    return lenis;
  }

  // Native fallback
  window.addEventListener('scroll', () => updateScrollProgress(window.scrollY), { passive: true });
  updateScrollProgress(window.scrollY);
  return null;
}

/* ── 3. Navigation Drawer & Active Highlight ── */
function initNavigation() {
  const burger = document.getElementById('navBurger');
  const menu = document.getElementById('navMenu');
  const items = document.querySelectorAll('.nav-item');

  if (burger && menu) {
    burger.addEventListener('click', () => {
      const open = menu.classList.toggle('is-open');
      burger.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        menu.classList.remove('is-open');
        burger.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  const sections = document.querySelectorAll('main section[id]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute('id');
          items.forEach((a) => {
            a.classList.toggle('active', a.getAttribute('href') === `#${id}`);
          });
        });
      },
      { rootMargin: '-40% 0px -50% 0px' }
    );
    sections.forEach((s) => io.observe(s));
  }
}

/* ── 4. Hero 70s~88s Bonfire Loop & Theater Mode Sync ── */
function initVideoSystems(lenis) {
  const heroVideo = document.getElementById('heroVideo');
  const theaterVideo = document.getElementById('theaterVideo');
  const theaterOverlay = document.getElementById('theaterOverlay');
  const theaterPlayBtn = document.getElementById('theaterPlayBtn');
  const heroWatchBtn = document.getElementById('heroWatchTrailerBtn');
  const modal = document.getElementById('trailerModal');
  const modalBackdrop = document.getElementById('trailerModalBackdrop');
  const modalClose = document.getElementById('trailerModalClose');
  const modalVideo = document.getElementById('modalVideo');

  const loopStart = Number(heroVideo?.dataset.loopStart || 70);
  const loopEnd = Number(heroVideo?.dataset.loopEnd || 88);
  let theaterPlaying = false;

  const pauseHero = () => {
    if (heroVideo && !heroVideo.paused) heroVideo.pause();
  };

  const resumeHero = () => {
    if (!heroVideo || theaterPlaying) return;
    heroVideo.play().catch(() => {});
  };

  if (heroVideo) {
    let activeStart = loopStart;
    let activeEnd = loopEnd;

    const armLoop = () => {
      const dur = heroVideo.duration || 0;
      if (dur >= loopEnd) {
        activeStart = loopStart;
        activeEnd = loopEnd;
        heroVideo.dataset.activeLoopRange = `${loopStart}-${loopEnd}`;
        try {
          heroVideo.currentTime = activeStart;
        } catch {
          // Wait for buffer
        }
      } else if (dur > 0) {
        activeStart = 0;
        activeEnd = Math.max(0.5, dur - 0.15);
        heroVideo.dataset.activeLoopRange = `0-${dur.toFixed(1)}`;
      }
      resumeHero();
    };

    if (heroVideo.readyState >= 1) {
      armLoop();
    } else {
      heroVideo.addEventListener('loadedmetadata', armLoop, { once: true });
    }

    heroVideo.addEventListener('timeupdate', () => {
      if (heroVideo.currentTime < activeStart - 0.35 || heroVideo.currentTime >= activeEnd) {
        heroVideo.currentTime = activeStart;
      }
    });

    heroVideo.addEventListener('ended', () => {
      heroVideo.currentTime = activeStart;
      resumeHero();
    });
  }

  const ensureVideoSrc = (vid) => {
    if (vid && !vid.getAttribute('src') && vid.dataset.src) {
      vid.src = vid.dataset.src;
      vid.load();
    }
  };

  // Inline 90s Letterbox Theater Player (Lazy-loaded on first Play)
  if (theaterVideo) {
    const playTheater = () => {
      ensureVideoSrc(theaterVideo);
      if (theaterOverlay) theaterOverlay.classList.add('is-hidden');
      theaterPlaying = true;
      pauseHero();
      theaterVideo.play().catch(() => {});
    };

    if (theaterPlayBtn) theaterPlayBtn.addEventListener('click', playTheater);

    theaterVideo.addEventListener('play', () => {
      if (theaterOverlay) theaterOverlay.classList.add('is-hidden');
      theaterPlaying = true;
      pauseHero();
    });

    theaterVideo.addEventListener('pause', () => {
      if (!modal || modal.hidden) {
        theaterPlaying = false;
        resumeHero();
      }
    });

    theaterVideo.addEventListener('ended', () => {
      theaterPlaying = false;
      if (theaterOverlay) theaterOverlay.classList.remove('is-hidden');
      resumeHero();
    });
  }

  // Hero WATCH TRAILER Fullscreen Modal (Lazy-loaded on open)
  if (modal && modalVideo) {
    const openModal = () => {
      ensureVideoSrc(modalVideo);
      theaterPlaying = true;
      pauseHero();
      if (theaterVideo && !theaterVideo.paused) theaterVideo.pause();
      if (lenis) lenis.stop();
      modal.hidden = false;
      document.body.classList.add('is-locked');
      modalVideo.currentTime = 0;
      modalVideo.play().catch(() => {});
    };

    const closeModal = () => {
      modalVideo.pause();
      modal.hidden = true;
      document.body.classList.remove('is-locked');
      if (lenis) lenis.start();
      theaterPlaying = false;
      resumeHero();
    };

    if (heroWatchBtn) heroWatchBtn.addEventListener('click', openModal);
    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modalBackdrop) modalBackdrop.addEventListener('click', closeModal);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });
  }
}

/* ── 5. Protagonist 3D Studio Stage & Minimal Spec Sheet ── */
function initProtagonist() {
  const host = document.getElementById('wandererViewer');
  if (!host) return;

  const viewer = new StudioModelViewer(host, { initialAsset: 'wanderer', phase: 1 });
  const tabs = document.querySelectorAll('[data-viewer-target]');
  const descEl = document.getElementById('wandererDesc');
  const sheetEl = document.getElementById('wandererSpecSheet');

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.viewerTarget;
      tabs.forEach((t) => {
        const active = t === btn;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });

      viewer.loadAsset(key);

      const data = WANDERER_DATA[key];
      if (data) {
        if (descEl) descEl.textContent = data.desc;
        if (sheetEl) {
          sheetEl.innerHTML = data.rows
            .map(([k, v]) => `<div class="spec-line"><dt>${k}</dt><dd>${v}</dd></div>`)
            .join('');
        }
      }
    });
  });
}

/* ── 6. Boss Encounter Phase I <-> Phase II Killing Point ── */
function initBossEncounter(cathedral) {
  const bossSection = document.getElementById('boss');
  const shakeLayer = document.getElementById('bossShakeLayer');
  const bossHost = document.getElementById('bossViewer');
  const swordHost = document.getElementById('abyssSwordViewer');
  const btnP1 = document.getElementById('btnPhase1');
  const btnP2 = document.getElementById('btnPhase2');

  if (!bossSection || !bossHost || !swordHost) return;

  const bossViewer = new StudioModelViewer(bossHost, { initialAsset: 'boss', phase: 1 });
  const swordViewer = new StudioModelViewer(swordHost, { initialAsset: 'sword-abyss', phase: 1 });

  const stateLabel = document.getElementById('bossStateLabel');
  const hpReadout = document.getElementById('bossHpReadout');
  const kicker = document.getElementById('bossPhaseKicker');
  const heading = document.getElementById('bossPhaseHeading');
  const copy = document.getElementById('bossPhaseCopy');
  const patternNodes = bossSection.querySelectorAll('[data-p1][data-p2]');

  let currentPhase = 1;

  function applyPhase(nextPhase) {
    const phase = nextPhase === 2 ? 2 : 1;
    const isIgniting = phase === 2 && currentPhase !== 2;
    currentPhase = phase;

    bossSection.dataset.bossPhase = String(phase);
    document.body.dataset.bossPhase = String(phase);

    if (btnP1) {
      btnP1.classList.toggle('active', phase === 1);
      btnP1.setAttribute('aria-pressed', String(phase === 1));
    }
    if (btnP2) {
      btnP2.classList.toggle('active', phase === 2);
      btnP2.setAttribute('aria-pressed', String(phase === 2));
    }

    // 1) Three.js Gothic Corridor Bloom Surge + Crimson Spotlights + 3x Embers + 0.35s 3D Camera Shake
    if (cathedral) {
      cathedral.setBossPhase(phase);
    }

    // 2) Heavy 0.35s Viewport Impulse Shake
    if (isIgniting && shakeLayer) {
      shakeLayer.classList.remove('is-shaking');
      void shakeLayer.offsetWidth;
      shakeLayer.classList.add('is-shaking');
      setTimeout(() => shakeLayer.classList.remove('is-shaking'), 380);
    }

    // 3) Boss & Gothic Relief Greatsword GLSL Rim-Light Flame Ignition
    bossViewer.setPhase(phase);
    swordViewer.setPhase(phase);

    // 4) Encounter Ledger & 12-Pattern Copy Transition
    const data = BOSS_PHASE_DATA[phase];
    if (stateLabel) stateLabel.textContent = data.state;
    if (hpReadout) hpReadout.textContent = data.hp;
    if (kicker) kicker.textContent = data.kicker;
    if (heading) heading.textContent = data.heading;
    if (copy) copy.textContent = data.copy;

    const attr = phase === 2 ? 'p2' : 'p1';
    patternNodes.forEach((node) => {
      if (node.dataset[attr]) node.textContent = node.dataset[attr];
    });
  }

  if (btnP1) btnP1.addEventListener('click', () => applyPhase(1));
  if (btnP2) btnP2.addEventListener('click', () => applyPhase(2));
}

/* ── 7. Combat Pillar List & Unity C# Tabs ── */
function initCombatAndUnity() {
  const rows = document.querySelectorAll('#pillarList .pillar-row');
  rows.forEach((row) => {
    const activate = () => {
      rows.forEach((r) => r.classList.remove('active'));
      row.classList.add('active');
    };
    row.addEventListener('mouseenter', activate);
    row.addEventListener('click', activate);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });

  const tabs = document.querySelectorAll('.utab');
  const panels = document.querySelectorAll('.upanel');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.sys;
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      panels.forEach((p) => p.classList.toggle('active', p.id === `sys-${key}`));
    });
  });
}

/* ── 8. GSAP ScrollTrigger Editorial Reveals & 3D Cathedral Tone Sync ── */
function initGsapScroll(cathedral) {
  const gsapLib = window.gsap;
  const ScrollTriggerLib = window.ScrollTrigger;

  const fallbackStats = () => {
    document.querySelectorAll('#wandererStats .hstat-bar').forEach((b) => {
      b.style.width = `${b.dataset.width || 0}%`;
    });
    document.querySelectorAll('#wandererStats .hstat-val').forEach((v) => {
      v.textContent = v.dataset.statTarget || '0';
    });
  };

  if (!gsapLib || !ScrollTriggerLib) {
    fallbackStats();
    return;
  }

  gsapLib.registerPlugin(ScrollTriggerLib);

  // Hero Entrance
  gsapLib.from('.hero-in', {
    y: 26,
    opacity: 0,
    duration: 1.05,
    stagger: 0.14,
    ease: 'power3.out',
    clearProps: 'transform,opacity',
  });

  // World Editorial Line-by-Line Mist Reveal
  const worldLines = gsapLib.utils.toArray('#world .world-line');
  if (worldLines.length) {
    gsapLib.from(worldLines, {
      y: 30,
      opacity: 0,
      filter: 'blur(6px)',
      duration: 0.95,
      stagger: 0.16,
      ease: 'power3.out',
      clearProps: 'transform,opacity,filter',
      scrollTrigger: {
        trigger: '#world',
        start: 'top 72%',
        once: true,
      },
    });
  }

  // Section Reveals
  gsapLib.utils.toArray('.reveal-up').forEach((el) => {
    gsapLib.from(el, {
      y: 34,
      opacity: 0,
      duration: 0.9,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
      scrollTrigger: {
        trigger: el,
        start: 'top 86%',
        once: true,
      },
    });
  });

  // Protagonist 1px Hairline Stat Gauges Animation
  const statsBox = document.getElementById('wandererStats');
  if (statsBox) {
    ScrollTriggerLib.create({
      trigger: statsBox,
      start: 'top 82%',
      once: true,
      onEnter: () => {
        statsBox.querySelectorAll('.hstat-bar').forEach((bar, i) => {
          gsapLib.to(bar, {
            width: `${bar.dataset.width || 0}%`,
            duration: 1.2,
            delay: i * 0.1,
            ease: 'power3.out',
          });
        });

        statsBox.querySelectorAll('.hstat-val').forEach((valEl, i) => {
          const target = Number(valEl.dataset.statTarget || 0);
          const obj = { n: 0 };
          gsapLib.to(obj, {
            n: target,
            duration: 1.2,
            delay: i * 0.1,
            ease: 'power2.out',
            onUpdate: () => {
              valEl.textContent = String(Math.round(obj.n));
            },
          });
        });
      },
    });
  }

  // Sync 3D Gothic Corridor Tone & Spotlight Colors with Active Section
  if (cathedral) {
    document.querySelectorAll('section[data-tone]').forEach((section) => {
      const tone = section.dataset.tone || 'hero';
      ScrollTriggerLib.create({
        trigger: section,
        start: 'top 55%',
        end: 'bottom 45%',
        onEnter: () => cathedral.setSectionTone(tone),
        onEnterBack: () => cathedral.setSectionTone(tone),
      });
    });
  }
}

/* ── Bootstrap ── */
document.addEventListener('DOMContentLoaded', () => {
  initFilmGrain();
  const canvas = document.getElementById('webgl-canvas');
  const cathedral = new AshenCathedralScene(canvas);
  const lenis = initLenis(cathedral);

  initNavigation();
  initVideoSystems(lenis);
  initProtagonist();
  initBossEncounter(cathedral);
  initCombatAndUnity();

  runPreloader(() => {
    initGsapScroll(cathedral);
  });
});

/* Opening page: names, languages and the Enter button.

   This is a plain script with no imports, so the page always works: if the 3D
   garden (garden.js + three.js from the internet) can't load, or the device has
   no 3D graphics, guests still see the names and can press Enter. */

(function () {
  'use strict';

  /* ---------------- Text (HU / EN / ZH) ---------------- */

  const TEXT = {
    hu: { eyebrow: 'Összeházasodunk', and: 'és', a: 'Barbara', b: 'Ádám', date: '2027. május 15.', enter: 'Belépés', hint: 'Érintsd meg a virágokat', htmlLang: 'hu', title: 'Barbara & Ádám · 2027. május 15.' },
    en: { eyebrow: 'We’re getting married', and: 'and', a: 'Barbara', b: 'Ádám', date: '15 May 2027', enter: 'Enter', hint: 'Touch the blossoms', htmlLang: 'en', title: 'Barbara & Ádám · 15 May 2027' },
    zh: { eyebrow: '我们要结婚了', and: '和', a: 'Barbara', b: 'Adam', date: '2027年5月15日', enter: '进入', hint: '轻触花朵', htmlLang: 'zh-Hans', title: 'Barbara & Adam · 2027年5月15日' },
  };

  function initialLang() {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (fromUrl && TEXT[fromUrl]) return fromUrl;
    try {
      const stored = localStorage.getItem('lang');
      if (stored && TEXT[stored]) return stored;
    } catch { /* private mode */ }
    return 'hu';
  }

  function setLang(lang) {
    const t = TEXT[lang];
    if (lang === 'zh' && !document.getElementById('zh-font')) {
      // Chinese serif font, loaded only when Chinese is picked (same as the invitation page).
      const link = document.createElement('link');
      link.id = 'zh-font';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500&family=Noto+Serif+SC:wght@300;400;500&display=swap';
      document.head.append(link);
    }
    document.documentElement.lang = t.htmlLang;
    document.title = t.title;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    document.querySelectorAll('.lang button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    try { localStorage.setItem('lang', lang); } catch { /* ignore */ }
  }

  document.querySelectorAll('.lang button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  setLang(initialLang());

  /* ---------------- Setup ---------------- */

  const canvas = document.getElementById('garden');
  const opening = document.getElementById('opening');
  const veil = document.getElementById('veil');
  const enterBtn = document.getElementById('enter');
  const hint = document.getElementById('hint');

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = coarse || Math.min(innerWidth, innerHeight) < 600;

  let garden = null;
  let leaving = false;

  function goToInvitation() {
    try {
      sessionStorage.setItem('cover-opened', '1');
      sessionStorage.setItem('petal-shower', '1'); // the invitation continues with a petal shower
    } catch { /* ignore */ }
    location.href = 'index.html';
  }

  function hasWebGL() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return false;
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext(); // free the test context right away
      return true;
    } catch {
      return false;
    }
  }

  function useFallback() {
    document.documentElement.classList.add('no-webgl');
    garden = null;
  }

  requestAnimationFrame(() => opening.classList.add('is-in'));
  setTimeout(() => {
    // Put focus on Enter for keyboard users, unless they already picked something.
    if (document.activeElement === document.body) enterBtn.focus({ preventScroll: true });
  }, 1600);

  enterBtn.addEventListener('click', () => {
    if (garden) {
      garden.enter();
      return;
    }
    if (leaving) return;
    leaving = true;
    opening.classList.add('is-leaving');
    veil.classList.add('is-on');
    setTimeout(goToInvitation, 500);
  });

  // Back button on phones can restore this page from memory: start fresh.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    leaving = false;
    veil.classList.remove('is-on');
    opening.classList.remove('is-leaving');
    if (garden) garden.reset();
  });

  // The 3D blossoms are switched off: the page shows the names, the birds and
  // Enter on the cream background. Set to true to bring them back.
  const SHOW_BLOSSOMS = false;

  if (!SHOW_BLOSSOMS || !hasWebGL()) {
    useFallback();
  } else {
    // Default scene: the blossom cluster. ?scene=garden shows the tree island instead.
    const scene = new URLSearchParams(location.search).get('scene') === 'garden' ? './garden.js' : './blossoms.js';
    import(scene)
      .then((m) => {
        if (leaving) return; // Enter was already pressed: don't start the scene
        try {
          garden = m.startGarden({ canvas, opening, veil, hint, small, reduceMotion, goToInvitation });
        } catch (err) {
          console.warn('3D garden could not start:', err);
          useFallback();
        }
      })
      .catch((err) => {
        console.warn('3D garden could not load:', err);
        useFallback();
      });
  }
})();

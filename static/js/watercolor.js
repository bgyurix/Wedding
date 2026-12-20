/* Watercolor branches: as you scroll, a painted branch grows in from the side
   of each section and its flower opens from a bud into full bloom.

   The pictures are cut from the sister's paintings (design/paintings, cut with
   design/cut.py). Each spray is two layers that line up exactly:
     - the branch (stem + leaves), revealed by a soft mask that sweeps from the
       side it grows from;
     - the flowers, which start as small closed buds and open up.
   Sprays live inside their section, so they move with the text when the
   language changes. Growth only goes forward: once a flower is open it stays. */
(function () {
  'use strict';

  const IMG = '../static/img/wc/';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sizes in px of the cut images; blooms are [x, y, w, h] as fractions of the spray.
  // dir = CSS gradient angle the branch grows towards (90 = to the right).
  const SPRAYS = {
    'quince':      { w: 610, h: 595, dir: 60,  blooms: [[0.0033, 0.3008, 0.3672, 0.2975], [0.3426, 0.7378, 0.3066, 0.2622]] },
    'quince-top':  { w: 509, h: 545, dir: 250, blooms: [[0.7446, 0.3651, 0.2554, 0.2606]] },
    'sweetpea':    { w: 840, h: 430, dir: 75,  blooms: [[0.3048, 0.393, 0.2024, 0.3767], [0.5619, 0.1209, 0.2369, 0.3814]] },
    'honeysuckle': { w: 694, h: 365, dir: 270, blooms: [[0.2939, 0.011, 0.5504, 0.7041]] },
    'passion':     { w: 740, h: 615, dir: 115, blooms: [[0.0662, 0.2016, 0.3635, 0.4293]] },
    'iris':        { w: 470, h: 312, dir: 40,  blooms: [[0.0043, 0.0513, 0.6723, 0.9167]] },
    'pompom':      { w: 334, h: 240, dir: 300, blooms: [[0.1168, 0.0792, 0.6347, 0.7167]] },
    'tulip':       { w: 490, h: 449, dir: 30,  blooms: [[0.2837, 0, 0.698, 0.6281]] },
    'sweetpea2':   { w: 430, h: 340, dir: 70,  blooms: [[0.3302, 0.3265, 0.3628, 0.5059]] },
    'quince-low':  { w: 570, h: 560, dir: 35,  blooms: [[0.1123, 0.4089, 0.3281, 0.3607], [0.5333, 0.6321, 0.3105, 0.2625]] },
  };

  // One flower per section. side = screen edge it hangs from; flip mirrors the
  // painting so a branch painted on the left can come from the right.
  // width: [desktop, phone] in vw (desktop is capped by max px); top: CSS value
  // (phoneTop overrides it on phones).
  // A page can bring its own plan (the opening page does) by setting
  // window.WC_PLAN before this script. delay = seconds before it starts growing.
  const PLAN = window.WC_PLAN || [
    { sel: '.hero',     spray: 'quince',      side: 'left',  flip: false, width: [32, 36], max: 560, top: '46%', phoneTop: '80%' },
    { sel: '.hero',     spray: 'quince-top',  side: 'right', flip: false, width: [26, 44], max: 460, top: '64px' },
    { sel: '#welcome',  spray: 'sweetpea',    side: 'left',  flip: false, width: [38, 70], max: 680, top: '6%' },
    { sel: '#schedule', spray: 'honeysuckle', side: 'right', flip: false, width: [38, 46], max: 640, top: '3%', phoneTop: '-3%' },
    { sel: '#location', spray: 'passion',     side: 'left',  flip: false, width: [34, 62], max: 580, top: '22%', phoneTop: '0%' },
    { sel: '#details',  spray: 'iris',        side: 'right', flip: true,  width: [30, 34], max: 500, top: '6%', phoneTop: '-2%' },
    { sel: '#faq',      spray: 'pompom',      side: 'left',  flip: true,  width: [24, 32], max: 380, top: '8%', phoneTop: '-2%' },
    { sel: '#rsvp',     spray: 'tulip',       side: 'right', flip: true,  width: [32, 38], max: 480, top: '30%', phoneTop: '4%' },
    { sel: '#contact',  spray: 'sweetpea2',   side: 'left',  flip: false, width: [30, 34], max: 500, top: '6%', phoneTop: '-6%' },
    { sel: '.footer',   spray: 'quince-low',  side: 'right', flip: true,  width: [30, 50], max: 480, top: '-8%' },
  ];

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const smooth = (t) => t * t * (3 - 2 * t);

  let H = window.innerHeight;
  let phone = window.innerWidth < 700;
  const items = [];

  function build(plan) {
    const host = document.querySelector(plan.sel);
    const s = SPRAYS[plan.spray];
    if (!host || !s) return;
    host.classList.add('has-wc');

    const el = document.createElement('div');
    el.className = 'wc wc--' + plan.side + (plan.flip ? ' wc--flip' : '');
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--ratio', s.w / s.h);

    const stem = new Image();
    stem.className = 'wc__stem';
    stem.alt = '';
    stem.decoding = 'async';
    if (plan.sel !== '.hero') stem.loading = 'lazy';
    stem.src = IMG + plan.spray + '.webp';
    el.appendChild(stem);

    const blooms = s.blooms.map((b, k) => {
      const img = new Image();
      img.className = 'wc__bloom';
      img.alt = '';
      img.decoding = 'async';
      if (plan.sel !== '.hero') img.loading = 'lazy';
      img.src = IMG + plan.spray + '-bloom' + (k + 1) + '.webp';
      img.style.left = b[0] * 100 + '%';
      img.style.top = b[1] * 100 + '%';
      img.style.width = b[2] * 100 + '%';
      img.style.height = b[3] * 100 + '%';
      el.appendChild(img);
      // A bloom starts opening once the growing edge has reached it.
      const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      const a = (s.dir * Math.PI) / 180;
      const dx = Math.sin(a), dy = -Math.cos(a);           // gradient direction
      const reach = (cx - 0.5) * dx + (cy - 0.5) * dy;      // -0.7 .. 0.7 along it
      const span = Math.abs(dx) + Math.abs(dy);              // gradient line length
      return { img, at: clamp01(0.5 + reach / span), sway: Math.random() * 6.28 };
    });

    host.appendChild(el);
    items.push({ plan, s, el, stem, blooms, grow: 0, target: 0, done: false });
  }

  function size() {
    H = window.innerHeight;
    phone = window.innerWidth < 700;
    for (const it of items) {
      const w = Math.min(it.plan.width[phone ? 1 : 0] * window.innerWidth / 100, phone ? 9999 : it.plan.max);
      it.el.style.width = Math.round(w) + 'px';
      it.el.style.top = (phone && it.plan.phoneTop) || it.plan.top;
    }
  }

  // Paint one spray at growth g (0..1) and time t (seconds, for the sway).
  function paint(it, g, t) {
    // Mask edge sweeps a little past both ends so the far tip fades in softly.
    const p = -20 + g * 140;
    const m = `linear-gradient(${it.s.dir}deg, #000 ${p - 22}%, rgba(0,0,0,.35) ${p - 8}%, transparent ${p}%)`;
    it.stem.style.webkitMaskImage = m;
    it.stem.style.maskImage = m;
    it.el.style.opacity = g > 0 ? 1 : 0;

    for (const b of it.blooms) {
      // Two stages once the growing edge reaches the flower: a small closed bud
      // appears and swells (first 35%), then it opens into the full flower.
      // Full bloom lands exactly when the branch is fully grown.
      const startAt = b.at * 0.6;
      const local = clamp01((g - startAt) / Math.max(0.2, 1 - startAt));
      const budIn = smooth(clamp01(local / 0.35));
      const open = ease(clamp01((local - 0.35) / 0.65));
      const sway = g >= 1 ? Math.sin(t * 0.7 + b.sway) * 1.6 : 0;
      const scale = 0.08 + 0.12 * budIn + 0.8 * open;       // bud 0.08 -> 0.2, bloom -> 1
      const sx = 0.45 + 0.55 * Math.pow(open, 0.6);           // a closed bud is narrow
      const rot = (1 - open) * -30 + sway;
      b.img.style.opacity = budIn.toFixed(3);
      b.img.style.transform = `rotate(${rot.toFixed(2)}deg) scale(${(scale * sx).toFixed(3)}, ${scale.toFixed(3)})`;
      const blur = (1 - open) * 2.5;
      b.img.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px) saturate(${(1.35 - 0.35 * open).toFixed(2)}) brightness(${(0.9 + 0.1 * open).toFixed(2)})` : '';
    }
  }

  function measure() {
    const atEnd = window.scrollY + H >= document.documentElement.scrollHeight - 4;
    for (const it of items) {
      const r = it.el.getBoundingClientRect();
      // Starts when the spray's top is 8% above the bottom of the screen,
      // done when its middle reaches the middle of the screen.
      const start = H * 0.92, end = H * 0.42 - r.height * 0.3;
      let g = clamp01((start - r.top) / Math.max(1, start - end));
      if (atEnd && r.top < H) g = 1;
      if (g > it.target) it.target = g;
    }
  }

  let last = 0, raf = 0;
  function frame(now) {
    raf = 0;
    const t = now / 1000;
    const dt = Math.min(0.05, last ? t - last : 0.016);
    last = t;
    let moving = false;
    for (const it of items) {
      if (it.plan.delay && now < it.plan.delay * 1000) { moving = true; continue; }
      if (it.grow < it.target) {
        // ease towards the target, at most a full grow in ~1.6 s
        it.grow = Math.min(it.target, it.grow + Math.max((it.target - it.grow) * (1 - Math.pow(0.04, dt)), dt * 0.08));
        moving = true;
      }
      const r = it.el.getBoundingClientRect();
      const visible = r.bottom > -50 && r.top < H + 50;
      if (visible && (it.grow > 0)) paint(it, it.grow, t);
      if (visible && it.grow >= 1) moving = true;              // gentle sway
    }
    if (moving) raf = requestAnimationFrame(frame);
  }
  function kick() {
    measure();
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  function init() {
    PLAN.forEach(build);
    size();
    if (reduce) {
      for (const it of items) { it.grow = it.target = 1; paint(it, 1, 0); }
      return;
    }
    for (const it of items) paint(it, 0, 0);
    kick();
    window.addEventListener('scroll', kick, { passive: true });
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); kick(); }, 150); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

    if (/[?&]debug/.test(location.search)) {
      window.__wc = {
        list: () => items.map((it) => ({ spray: it.plan.spray, sel: it.plan.sel, grow: +it.grow.toFixed(3), top: Math.round(it.el.getBoundingClientRect().top + window.scrollY) })),
        growAll: () => { for (const it of items) it.target = 1; kick(); },
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

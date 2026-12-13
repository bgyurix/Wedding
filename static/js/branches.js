/* Cherry blossom branches that grow as you scroll the invitation page,
   inspired by the drawn lines on lusion.co.

   Branches sit at the left and right edges along the page, about one every
   1.5 screens, in the free space between texts. As one scrolls into view, the
   twig draws on from the edge along a gentle curve, its side shoots follow
   and buds open into blossoms. Scrolling back up un-draws it again, the same
   way Lusion's lines work.

   - Placed only where they don't cover headings, text, buttons or form fields.
   - Never blocks clicks; hidden behind the envelope cover.
   - For people who turned off animations: the branches are simply there,
     fully grown, with no drawing animation.

   Plain 2D canvas, no libraries. Nothing runs while the page isn't scrolling.
   Add ?debug to the address to get window.__branches for testing. */

(function () {
  'use strict';

  const canvas = document.createElement('canvas');
  if (!canvas.getContext) return;
  canvas.className = 'branches';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  // A seeded random generator, so branches keep their shape across resizes.
  let seed = 20270515;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rnd = (a, b) => a + rand() * (b - a);

  const BARK_BASE = [74, 59, 56]; // #4a3b38
  const BARK_TIP = [107, 87, 83]; // #6b5753
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let small = false;
  let branches = [];

  /* ---------------- Geometry helpers ---------------- */

  function bezier(p, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
      y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y,
    };
  }

  // Sample a curve into points with s = 0..1 along its length.
  function sample(fn, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(fn(i / n));
    let len = 0;
    pts[0].d = 0;
    for (let i = 1; i <= n; i++) {
      len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      pts[i].d = len;
    }
    pts.forEach((p) => { p.s = p.d / len; });
    return { pts, len };
  }

  function at(pts, s) {
    const n = pts.length - 1;
    let i = 1;
    while (i < n && pts[i].s < s) i++;
    const a = pts[i - 1];
    const b = pts[i];
    const k = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), ang: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  /* ---------------- Placing branches along the page ---------------- */

  // Page positions (document coordinates) of things a branch must not cover.
  function obstacles() {
    const out = [];
    const sy = window.scrollY;
    document.querySelectorAll('main h1, main h2, main h3, main p, main li, main label, main button, main a, main input, main textarea, main select, main img, main iframe, main summary, main details, .faq, .faq__icon, .btn, .countdown, .topbar')
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        out.push({ left: r.left, right: r.right, top: r.top + sy, bottom: r.bottom + sy });
      });
    return out;
  }

  function hits(pts, rects, m) {
    for (const p of pts) {
      for (const r of rects) {
        if (p.x > r.left - m && p.x < r.right + m && p.y > r.top - m && p.y < r.bottom + m) return true;
      }
    }
    return false;
  }

  function buildBranch(side, y0, rects) {
    const reach = W * (small ? rnd(0.42, 0.56) : rnd(0.3, 0.42));
    const base = Math.max(5, Math.min(15, W * (small ? 0.02 : 0.011))); // thickness at the edge
    const R = small ? W * 0.036 : Math.min(H * rnd(0.025, 0.033), 28); // blossom size
    const edgeX = side < 0 ? -W * 0.025 : W * 1.025;
    const dir = side < 0 ? 1 : -1;
    const bend = H * rnd(-0.16, 0.16);
    const ctrl = [
      { x: edgeX, y: y0 },
      { x: edgeX + dir * reach * 0.35, y: y0 + bend * 0.9 },
      { x: edgeX + dir * reach * 0.7, y: y0 + bend * 1.1 },
      { x: edgeX + dir * reach, y: y0 + bend * 0.6 + rnd(-0.04, 0.04) * H },
    ];
    const main = sample((t) => bezier(ctrl, t), 90);
    if (hits(main.pts.filter((p) => p.s > 0.04), rects, R)) return null;

    const knobs = [];
    for (let s = rnd(0.12, 0.2); s < 0.95; s += rnd(0.18, 0.25)) knobs.push({ s, amt: rnd(-0.15, 0.15) });

    const shoots = [];
    const nShoots = small ? 2 + Math.round(rand()) : 3 + Math.round(rnd(0, 2));
    for (let k = 0; k < nShoots; k++) {
      const s = lerp(0.3, 0.85, (k + rnd(0.1, 0.9)) / nShoots);
      const p = at(main.pts, s);
      const up = k % 2 ? 1 : -1;
      const ang = p.ang + up * rnd(25, 55) * (Math.PI / 180);
      const len = main.len * rnd(0.08, 0.18);
      const curl = rnd(-0.35, 0.35);
      const shoot = sample((t) => ({
        x: p.x + Math.cos(ang + curl * t) * len * t,
        y: p.y + Math.sin(ang + curl * t) * len * t,
      }), 14);
      if (hits(shoot.pts, rects, R)) return null;
      shoots.push({ s, ...shoot });
    }

    const blossoms = [];
    shoots.forEach((sh, i) => blossoms.push({ host: i, at: rnd(0.85, 1), r: R * rnd(0.75, 1.05) }));
    blossoms.push({ host: -1, at: 0.985, r: R * rnd(0.8, 1) });
    const extra = (small ? rnd(1, 2.5) : rnd(2, 4.5)) | 0;
    for (let i = 0; i < extra; i++) blossoms.push({ host: -1, at: rnd(0.38, 0.92), r: R * rnd(0.6, 0.95), off: rnd(-0.6, 0.6) });
    blossoms.forEach((b) => {
      b.bud = rand() < 0.3;
      b.rot = rnd(0, Math.PI * 2);
    });

    let top = Infinity;
    let bottom = -Infinity;
    for (const p of main.pts) { top = Math.min(top, p.y); bottom = Math.max(bottom, p.y); }
    for (const sh of shoots) for (const p of sh.pts) { top = Math.min(top, p.y); bottom = Math.max(bottom, p.y); }
    return { side, base, main, knobs, shoots, blossoms, top: top - R, bottom: bottom + R, y0, growth: reduce ? 1 : 0 };
  }

  // Each branch is tied to the section it sits next to, so it moves with that
  // section when texts change length (another language, an opened question).
  function sections() {
    return [...document.querySelectorAll('main section, .hero, footer')];
  }
  function docTop(el) {
    return el.getBoundingClientRect().top + window.scrollY;
  }
  function anchorFor(y, secs) {
    let best = null;
    let bestTop = -Infinity;
    for (const el of secs) {
      const t = docTop(el);
      if (t <= y && t > bestTop) { best = el; bestTop = t; }
    }
    return best ? { el: best, y0: bestTop } : null;
  }
  // How far a branch's section has moved since the branch was placed.
  function updateShifts() {
    for (const b of branches) {
      b.dy = b.anchor && b.anchor.el.isConnected ? docTop(b.anchor.el) - b.anchor.y0 : 0;
    }
  }

  // Does a placed branch (with its current shift) now cover something?
  function stillClear(b, rects) {
    const R = b.blossoms.reduce((m, bl) => Math.max(m, bl.r), 0);
    const moved = (pts) => pts.map((p) => ({ x: p.x, y: p.y + b.dy, s: p.s }));
    if (hits(moved(b.main.pts).filter((p) => p.s > 0.04), rects, R)) return false;
    return !b.shoots.some((sh) => hits(moved(sh.pts), rects, R));
  }

  // Fill the page with about one branch every 1.5 screens, alternating sides,
  // in free spots. Branches that are already there (keep) stay as they are.
  function fill(keep, rects) {
    seed = 20270515;
    const pageH = document.documentElement.scrollHeight;
    const secs = sections();
    const placed = keep.slice();
    const yOf = (b) => b.y0 + b.dy;
    let side = rand() < 0.5 ? -1 : 1;
    let y = H * 0.75; // the first one shows after a little scrolling, not on top of the names
    // Stop a screen before the end: a branch lower down can't be scrolled far
    // enough to finish growing, so it would look stuck half-drawn.
    const lastY = pageH - H * 1.05;
    while (y < lastY) {
      // an existing branch in this stretch: keep it and continue after it
      const near = placed.find((b) => yOf(b) >= y - H * 0.2 && yOf(b) < y + H * 1.1);
      if (near) {
        side = -near.side;
        y = Math.max(y, yOf(near) + H * 1.25);
        continue;
      }
      let made = null;
      for (let k = 0; k < 14 && !made; k++) {
        const s = k % 2 ? -side : side; // both sides if needed
        made = buildBranch(s, y + rnd(0, H * 0.6), rects);
        if (made) side = s;
      }
      if (made && made.bottom < lastY + H * 0.35) {
        made.anchor = anchorFor(made.y0, secs);
        made.dy = 0;
        placed.push(made);
        side = -side;
        y = made.y0 + H * rnd(1.25, 1.6);
      } else {
        y += H * 0.35;
      }
    }
    return placed.filter((b) => !keep.includes(b)); // only the new ones
  }

  const dying = []; // branches fading out because text moved under them

  // Page content changed (language switch, a question opened...): keep the
  // branches that are still clear, fade out the ones that now cover text,
  // and add new ones only where a gap opened up.
  function refresh() {
    updateShifts();
    const rects = obstacles();
    const keep = [];
    for (const b of branches) {
      const pageEnd = document.documentElement.scrollHeight - H * 0.7;
      if (stillClear(b, rects) && b.bottom + b.dy < pageEnd) keep.push(b);
      else { b.fade = 1; dying.push(b); }
    }
    const sy = window.scrollY;
    const added = fill(keep, rects);
    // a new branch already on screen grows in; one further down starts ready
    for (const b of added) {
      const inView = b.bottom > sy && b.top < sy + H;
      b.growth = inView ? 0 : targetGrowth(b, sy);
    }
    branches = keep.concat(added).sort((a, b) => (a.y0 + a.dy) - (b.y0 + b.dy));
    kick();
  }

  // Width changed (window resized, phone rotated): everything is placed anew,
  // already grown to match the scroll position, so nothing flashes.
  function rebuild() {
    branches = [];
    dying.length = 0;
    branches = fill([], obstacles());
    const sy = window.scrollY;
    for (const b of branches) b.growth = targetGrowth(b, sy);
    kick();
  }

  /* ---------------- Drawing ---------------- */

  function widthAt(b, s) {
    let w = b.base * (1 - 0.75 * s);
    for (const k of b.knobs) w *= 1 + k.amt * Math.max(0, 1 - Math.abs(s - k.s) / 0.04);
    return w;
  }

  function stroke(pts, upto, widthFn, from, to) {
    if (upto <= 0) return;
    ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      let b = pts[i];
      if (a.s >= upto) break;
      if (b.s > upto) {
        const k = (upto - a.s) / (b.s - a.s);
        b = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: upto };
      }
      const s = (a.s + b.s) / 2;
      ctx.lineWidth = widthFn(s);
      ctx.strokeStyle = mix(from, to, s);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // a thin lighter line on the upper side for a bit of roundness
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(138, 116, 109, 0.35)';
    ctx.beginPath();
    let started = false;
    for (const p of pts) {
      if (p.s > upto) break;
      const off = widthFn(p.s) * 0.28;
      if (!started) { ctx.moveTo(p.x, p.y - off); started = true; } else ctx.lineTo(p.x, p.y - off);
    }
    ctx.stroke();
  }

  function petalPath(len, wid) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.3, -wid * 0.9, -len * 0.9, -wid * 0.25, -len);
    ctx.lineTo(0, -len * 0.86); // notch
    ctx.lineTo(wid * 0.25, -len);
    ctx.bezierCurveTo(wid * 0.9, -len * 0.9, wid, -len * 0.3, 0, 0);
    ctx.closePath();
  }

  function drawBlossom(x, y, r, rot, open) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (open < 0.35) {
      const k = open / 0.35; // bud
      ctx.fillStyle = '#e48aa5';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (0.12 + 0.16 * k), r * (0.18 + 0.2 * k), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // opening with a small overshoot (1 -> 1.12 -> 1)
      const k = (open - 0.35) / 0.65;
      const scale = k < 0.7 ? lerp(0.35, 1.12, k / 0.7) : lerp(1.12, 1, (k - 0.7) / 0.3);
      const len = r * scale;
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i / 5) * Math.PI * 2);
        const g = ctx.createLinearGradient(0, 0, 0, -len);
        g.addColorStop(0, '#e89bb0');
        g.addColorStop(0.45, '#f7dfe6');
        g.addColorStop(1, '#fdf1f4');
        ctx.fillStyle = g;
        petalPath(len, len * 0.55);
        ctx.fill();
        ctx.strokeStyle = 'rgba(214, 120, 150, 0.35)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#c0436b';
      ctx.beginPath();
      ctx.arc(0, 0, len * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d9b25f';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * len * 0.3, Math.sin(a) * len * 0.3, Math.max(0.8, len * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBranch(b) {
    const g = b.growth;
    if (g <= 0.001) return;
    stroke(b.main.pts, g, (s) => widthAt(b, s), BARK_BASE, BARK_TIP);
    const shootG = b.shoots.map((sh) => clamp01((g - sh.s) / 0.15));
    b.shoots.forEach((sh, i) => {
      const w0 = widthAt(b, sh.s) * 0.55;
      stroke(sh.pts, shootG[i], (s) => lerp(w0, w0 * 0.25, s), BARK_TIP, BARK_TIP);
    });
    for (const bl of b.blossoms) {
      const progress = bl.host < 0 ? g : shootG[bl.host];
      // buds appear as the tip passes, then open over the next bit of growth
      const open = clamp01((progress - bl.at + 0.02) / 0.12) * (bl.bud ? 0.34 : 1);
      if (open <= 0) continue;
      const pts = bl.host < 0 ? b.main.pts : b.shoots[bl.host].pts;
      let p = at(pts, Math.min(bl.at, 1));
      if (bl.off) {
        const n = p.ang + Math.PI / 2;
        const w = widthAt(b, bl.at);
        p = { x: p.x + Math.cos(n) * w * bl.off * 1.6, y: p.y + Math.sin(n) * w * bl.off * 1.6 };
      }
      drawBlossom(p.x, p.y, bl.r, bl.rot, open);
    }
  }

  /* ---------------- Scroll -> growth ---------------- */

  // How much of a branch should be drawn for the current scroll position:
  // it starts when its top comes up through the lower part of the screen and
  // is complete once it has moved about 55% of a screen further.
  function targetGrowth(b, sy) {
    if (reduce) return 1;
    const k = clamp01((sy + H * 0.92 - (b.top + (b.dy || 0))) / (H * 0.55));
    return k * k * (3 - 2 * k); // eased in and out, like Lusion's lines
  }

  let raf = 0;
  let last = 0;

  function frame(ms) {
    const dt = Math.min((ms - last) / 1000, 1 / 20);
    last = ms;
    const sy = window.scrollY;
    let moving = false;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // keep the top bar clear
    const bar = document.getElementById('topbar');
    const clipTop = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, clipTop, W, H - clipTop);
    ctx.clip();

    const show = (b) => {
      if (b.bottom + b.dy < sy || b.top + b.dy > sy + H) return; // off screen
      ctx.save();
      ctx.translate(0, b.dy - sy);
      drawBranch(b);
      ctx.restore();
    };

    for (const b of branches) {
      const target = targetGrowth(b, sy);
      // follow the scroll smoothly instead of jumping
      const next = lerp(b.growth, target, 1 - Math.exp(-9 * dt));
      b.growth = Math.abs(next - target) < 0.002 ? target : next;
      if (b.growth !== target) moving = true;
      show(b);
    }
    for (let i = dying.length - 1; i >= 0; i--) {
      const b = dying[i];
      b.fade -= dt / 0.4;
      if (b.fade <= 0) { dying.splice(i, 1); continue; }
      ctx.globalAlpha = b.fade;
      show(b);
      ctx.globalAlpha = 1;
      moving = true;
    }
    ctx.restore();

    raf = moving ? requestAnimationFrame(frame) : 0;
  }

  function kick() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function measure() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const widthChanged = window.innerWidth !== W;
    W = window.innerWidth;
    H = window.innerHeight;
    small = W <= 700;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    return widthChanged;
  }

  // Window resized: place everything anew only if the width changed (a height
  // change is usually just the phone's address bar showing or hiding).
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (measure()) rebuild(); else refresh(); }, 200);
  });

  // Page content changed (language, opened question, RSVP step): branches
  // follow their sections at once, then the layout is checked once it settles.
  let contentTimer = 0;
  const contentChanged = () => {
    updateShifts();
    kick();
    clearTimeout(contentTimer);
    contentTimer = setTimeout(refresh, 450);
  };
  if ('ResizeObserver' in window) new ResizeObserver(contentChanged).observe(document.body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(contentChanged);
  window.addEventListener('scroll', kick, { passive: true });

  measure();
  rebuild();

  if (new URLSearchParams(location.search).has('debug')) {
    window.__branches = {
      list: () => branches.map((b) => ({ top: Math.round(b.top + b.dy), side: b.side, growth: +b.growth.toFixed(2), blossoms: b.blossoms.length })),
      ids: () => branches.map((b) => b),
      dying: () => dying.length,
    };
  }
})();

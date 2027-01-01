/* Little white doves fly out of the church tower's windows.

   When the church painting (.church__figure, on the invitation and the save
   the date) comes into view, a few doves slip out of the three belfry windows
   one after another, flap their wings and fly off in a soft curve into the
   sky, growing a little as they come nearer and fading out. It repeats every
   8 seconds while the painting is on screen. Nothing moves with
   prefers-reduced-motion.

   Smooth on phones: the doves are drawn on the falling petals' canvas
   (static/js/petals.js), which is redrawn every frame anyway. A dove is a
   picture drawn once in a few wing positions; each frame only places it. As
   separate moving elements they added layers for the browser to move, and
   the petals stuttered while they flew.

   Window positions are fractions of the painting (static/img/church-*.webp). */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // the three arched belfry windows: x, y as fractions of the painting
  const WINDOWS = [[0.690, 0.428], [0.717, 0.428], [0.744, 0.428]];

  /* ----- The dove picture: side view, flying right ----- */

  // A small round head, a full breast tapering to a fanned tail, and long
  // wings whose trailing edge ends in soft feather tips. Coordinates are in a
  // box from (-32, -30) to (32, 14); the body's centre is at about (0, 0).
  const BOX = { x: -32, y: -30, w: 64, h: 44 };
  const FAR = 'M-3 -1.5 C -1 -11, 6 -19, 17 -23.5 C 15.2 -21.4, 14.4 -20, 14.2 -18.6 C 12.8 -18.8, 11.8 -17.8, 11.6 -16.2 C 10.2 -16.3, 9.2 -15.2, 9.1 -13.6 C 7.8 -13.6, 6.9 -12.4, 7 -10.8 C 5.8 -10.6, 5 -9.4, 5.2 -7.8 C 5.6 -5.4, 6.6 -3.2, 7.8 -1.2 Z';
  const BODY = 'M-28 1.8 C -26 0.4, -24.5 -0.6, -23.2 -1 L -27 -3.2 C -24 -3, -20 -2.6, -16 -2 C -9 -4, 2 -4.4, 11 -3.2 C 12.6 -6.2, 17 -7.2, 19.8 -5.2 C 21 -4.4, 21.6 -3.8, 22 -3.4 L 25.8 -2.6 L 21.8 -1.4 C 20.4 1.4, 16.4 3.2, 11 3.6 C 4 5.4, -7 5, -14 2.8 C -18 3, -23 2.9, -28 1.8 Z';
  const NEAR = 'M-7 0 C -7.5 -12, -1 -22, 11 -28 C 9.2 -25.6, 8.4 -24, 8.2 -22.4 C 6.7 -22.6, 5.5 -21.5, 5.4 -19.8 C 3.9 -19.8, 2.9 -18.6, 2.9 -16.9 C 1.5 -16.8, 0.6 -15.6, 0.7 -13.9 C -0.6 -13.6, -1.3 -12.3, -1.1 -10.6 C -1.6 -8.2, -0.2 -4.6, 3.4 0.6 C 0 1.4, -4 1.2, -7 0 Z';
  const FAR_ROOT = [1, -1.2];     // where each wing joins the back; it beats from here
  const NEAR_ROOT = [-3.9, 1.4];

  // wing positions, from fully raised (1) to just below the body (-0.5)
  const POSES = 9;
  const RES = 4;                  // sprite pixels per box unit (sharp on 3x screens)
  let sprites = null;

  function drawSprites() {
    if (typeof Path2D === 'undefined') return [];
    const far = new Path2D(FAR), body = new Path2D(BODY), near = new Path2D(NEAR);
    const out = [];
    for (let k = 0; k < POSES; k++) {
      const sy = 1 - 1.5 * k / (POSES - 1);
      const c = document.createElement('canvas');
      c.width = BOX.w * RES;
      c.height = BOX.h * RES;
      const g = c.getContext('2d');
      g.setTransform(RES, 0, 0, RES, -BOX.x * RES, -BOX.y * RES);
      // white birds need a whisper of shade to read against the pale sky
      g.shadowColor = 'rgba(90, 70, 55, 0.28)';
      g.shadowBlur = 1 * RES;
      g.shadowOffsetY = 0.5 * RES;
      g.strokeStyle = 'rgba(120, 106, 96, 0.42)';
      g.lineWidth = 0.6;
      g.lineJoin = 'round';
      const wing = (path, root, fill) => {
        g.save();
        g.translate(root[0], root[1]);
        g.scale(1, sy);
        g.translate(-root[0], -root[1]);
        g.fillStyle = fill;
        g.fill(path);
        g.stroke(path);
        g.restore();
      };
      wing(far, FAR_ROOT, '#ece7e0');
      const grad = g.createLinearGradient(0, -7, 0, 5);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#ebe6df');
      g.fillStyle = grad;
      g.fill(body);
      g.stroke(body);
      wing(near, NEAR_ROOT, '#fffdf9');
      g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(70, 58, 52, 0.7)';
      g.beginPath();
      g.arc(17.6, -3.9, 0.55, 0, Math.PI * 2);
      g.fill();
      out.push(c);
    }
    return out;
  }

  /* ----- Timing helpers ----- */

  const rand = (a, b) => a + Math.random() * (b - a);

  // CSS-style cubic-bezier easing
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = (t) => ((ax * t + bx) * t + cx) * t;
    const dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return (x) => {
      let t = x;
      for (let i = 0; i < 6; i++) {
        const d = dX(t);
        if (Math.abs(d) < 1e-6) break;
        t -= (X(t) - x) / d;
      }
      t = Math.min(1, Math.max(0, t));
      return ((ay * t + by) * t + cy) * t;
    };
  }
  const flightEase = bezier(0.35, 0.1, 0.45, 1);
  const flapEase = bezier(0.45, 0, 0.55, 1);

  // a point and the direction of travel on a cubic curve
  function onCurve(c, t) {
    const u = 1 - t;
    const x = u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0];
    const y = u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1];
    const dx = 3 * u * u * (c[1][0] - c[0][0]) + 6 * u * t * (c[2][0] - c[1][0]) + 3 * t * t * (c[3][0] - c[2][0]);
    const dy = 3 * u * u * (c[1][1] - c[0][1]) + 6 * u * t * (c[2][1] - c[1][1]) + 3 * t * t * (c[3][1] - c[2][1]);
    return [x, y, Math.atan2(dy, dx)];
  }

  // the wing beat: mostly raised in a soft V, then a quick downstroke that
  // ends just below the body, back and forth
  function wingPose(ms, d) {
    let c = ms / d.flap + d.flapOff;
    const k = Math.floor(c);
    let p = c - k;
    if (k % 2) p = 1 - p;
    p = flapEase(p);
    const sy = p < 0.35 ? 1 : p < 0.8 ? 1 - 1.5 * (p - 0.35) / 0.45 : -0.5;
    return Math.round((1 - sy) / 1.5 * (POSES - 1));
  }

  /* ----- Flights ----- */

  const flights = [];   // { fig, start, dur, dir, size, curve (fractions), flap, flapOff }
  const topbar = document.getElementById('topbar');

  function launch(fig, delay, forceDir) {
    const [wx, wy] = WINDOWS[Math.floor(Math.random() * WINDOWS.length)];
    const right = Math.random() < 0.72;          // most fly off over the Danube side
    const dir = forceDir || (right ? 1 : -1);
    // the path in fractions of the painting, so it follows any resize
    const dx = dir * rand(0.28, 0.5), dy = -rand(0.28, 0.42);
    flights.push({
      fig,
      start: performance.now() + delay,
      dur: rand(5600, 7000),
      dir,
      size: rand(0.05, 0.062),                   // wingspan, relative to the painting's width
      curve: [
        [wx, wy],
        [wx + dir * 0.05, wy - 0.02],            // slips out almost level
        [wx + dx * 0.55, wy + dy * 0.35],
        [wx + dx, wy + dy],
      ],
      flap: rand(300, 380),
      flapOff: Math.random() * 2,
    });
  }

  function draw(ctx, dpr, now) {
    if (!flights.length) return;
    if (!sprites) sprites = drawSprites();
    if (!sprites.length) { flights.length = 0; return; }
    // never over the fixed top bar
    const clipTop = topbar ? Math.max(0, topbar.getBoundingClientRect().bottom) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, clipTop, ctx.canvas.width / dpr, ctx.canvas.height / dpr);
    ctx.clip();
    const rects = new Map();
    for (let i = flights.length - 1; i >= 0; i--) {
      const d = flights[i];
      const ms = now - d.start;
      if (ms < 0) continue;
      const t = ms / d.dur;
      if (t >= 1) { flights.splice(i, 1); continue; }
      let r = rects.get(d.fig);
      if (!r) { r = d.fig.getBoundingClientRect(); rects.set(d.fig, r); }
      if (r.bottom < 0 || r.top > window.innerHeight || !r.width) continue;

      const e = flightEase(t);
      const [fx, fy] = onCurve(d.curve, e);
      // on screen the painting keeps its proportions, so a direction in
      // fractions needs the height/width ratio to become a real angle
      const [, , h2] = onCurve(d.curve.map(([x, y]) => [x * r.width, y * r.height]), e);
      let ang = h2 * 180 / Math.PI;
      // a climbing bird keeps its body nearly level and only lifts its head:
      // show about a third of the path's slope
      const level = d.dir > 0 ? 0 : (ang > 0 ? 180 : -180);
      ang = level + (ang - level) * 0.35;
      const s = 0.18 + 0.82 * Math.min(1, e * 1.6);   // small in the window, full size soon after
      const alpha = e < 0.08 ? e / 0.08 : e > 0.72 ? Math.max(0, (1 - e) / 0.28) : 1;

      const w = r.width * d.size, h = w * BOX.h / BOX.w;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(r.left + fx * r.width, r.top + fy * r.height);
      ctx.rotate(ang * Math.PI / 180);
      ctx.scale(s, d.dir * s);    // heading left: turned round and flipped, never mirrored
      ctx.globalAlpha = alpha;
      // the box's (0, 0), the body, sits on the path
      ctx.drawImage(sprites[wingPose(ms, d)], BOX.x / BOX.w * w, BOX.y / BOX.h * h, w, h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function flock(fig) {
    const count = 2 + Math.floor(Math.random() * 2);   // 2-3 doves
    let t = 0;
    for (let i = 0; i < count; i++) {
      launch(fig, t);
      t += rand(500, 1100);
    }
  }

  function setup(fig) {
    if (fig.dataset.doves) return;
    fig.dataset.doves = '1';
    let visible = false, timer = 0;
    const next = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (visible && !document.hidden) flock(fig);
        if (visible) next(8000);                 // a new little flight every 8 s
      }, ms);
    };
    new IntersectionObserver((entries) => {
      for (const e of entries) {
        const was = visible;
        visible = e.isIntersecting;
        if (visible && !was) next(700);          // first flight soon after it comes into view
        if (!visible) clearTimeout(timer);
      }
    }, { threshold: 0.45 }).observe(fig);
  }

  function start() {
    // the petals' canvas draws the doves; without it (very old browsers) none fly
    if (!document.querySelector('canvas.petals')) return;
    (window.__petalsOverlay = window.__petalsOverlay || []).push(draw);
    document.querySelectorAll('.church__figure').forEach(setup);
    // ?debug: window.__doves.fly(-1) sends one dove off to the left, fly(1) to the right
    if (/[?&]debug/.test(location.search)) {
      window.__doves = {
        fly: (dir) => document.querySelectorAll('.church__figure').forEach((f) => launch(f, 0, dir)),
        count: () => flights.length,
      };
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

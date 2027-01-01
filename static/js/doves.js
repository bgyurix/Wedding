/* Little white doves fly out of the church tower's windows.

   The church painting (.church__figure, on the invitation and the save the
   date) gets an overlay. When the painting comes into view a few doves slip
   out of the three belfry windows one after another, flap their wings and
   fly off in a soft curve into the sky, growing a little as they come nearer
   and fading out. It repeats every 8 seconds while the painting is on screen.
   Nothing moves with prefers-reduced-motion.

   Window positions are fractions of the painting (static/img/church-*.webp). */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // the three arched belfry windows: x, y as fractions of the painting
  const WINDOWS = [[0.718, 0.415], [0.746, 0.415], [0.775, 0.415]];

  // a dove in side view, flying right: a small round head, a full breast
  // tapering to a fanned tail, and long wings whose trailing edge ends in
  // soft feather tips. Two wings, so they can beat; a faint grey wash under
  // the belly and on the far wing gives it a little depth.
  let uid = 0;
  const dove = () => {
    const g = 'dvg' + (++uid);
    return `
    <svg viewBox="-32 -28 64 40" aria-hidden="true">
      <defs>
        <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ebe6df"/>
        </linearGradient>
      </defs>
      <path class="dove__wing dove__wing--far" d="M-3 -1.5 C -1 -11, 6 -19, 17 -23.5 C 15.2 -21.4, 14.4 -20, 14.2 -18.6 C 12.8 -18.8, 11.8 -17.8, 11.6 -16.2 C 10.2 -16.3, 9.2 -15.2, 9.1 -13.6 C 7.8 -13.6, 6.9 -12.4, 7 -10.8 C 5.8 -10.6, 5 -9.4, 5.2 -7.8 C 5.6 -5.4, 6.6 -3.2, 7.8 -1.2 Z"/>
      <path class="dove__body" fill="url(#${g})" d="M-28 1.8 C -26 0.4, -24.5 -0.6, -23.2 -1 L -27 -3.2 C -24 -3, -20 -2.6, -16 -2 C -9 -4, 2 -4.4, 11 -3.2 C 12.6 -6.2, 17 -7.2, 19.8 -5.2 C 21 -4.4, 21.6 -3.8, 22 -3.4 L 25.8 -2.6 L 21.8 -1.4 C 20.4 1.4, 16.4 3.2, 11 3.6 C 4 5.4, -7 5, -14 2.8 C -18 3, -23 2.9, -28 1.8 Z"/>
      <path class="dove__wing dove__wing--near" d="M-7 0 C -7.5 -12, -1 -22, 11 -28 C 9.2 -25.6, 8.4 -24, 8.2 -22.4 C 6.7 -22.6, 5.5 -21.5, 5.4 -19.8 C 3.9 -19.8, 2.9 -18.6, 2.9 -16.9 C 1.5 -16.8, 0.6 -15.6, 0.7 -13.9 C -0.6 -13.6, -1.3 -12.3, -1.1 -10.6 C -1.6 -8.2, -0.2 -4.6, 3.4 0.6 C 0 1.4, -4 1.2, -7 0 Z"/>
      <circle class="dove__eye" cx="17.6" cy="-3.9" r="0.55"/>
    </svg>`;
  };

  const rand = (a, b) => a + Math.random() * (b - a);

  // points along a cubic curve, for the flight path
  function curve(p0, p1, p2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      ]);
    }
    return out;
  }

  function launch(layer, delay, forceDir) {
    const W = layer.clientWidth, H = layer.clientHeight;
    if (!W || !H) return;
    const [wx, wy] = WINDOWS[Math.floor(Math.random() * WINDOWS.length)];
    const x0 = wx * W, y0 = wy * H;
    const right = Math.random() < 0.72;          // most fly off over the Danube side
    const dir = forceDir || (right ? 1 : -1);
    const size = W * rand(0.05, 0.062);          // final wingspan, relative to the painting
    const dx = dir * W * rand(0.28, 0.5), dy = -H * rand(0.28, 0.42);
    const pts = curve(
      [x0, y0],
      [x0 + dir * W * 0.05, y0 - H * 0.02],      // slips out almost level
      [x0 + dx * 0.55, y0 + dy * 0.35],
      [x0 + dx, y0 + dy], 14);

    const bird = document.createElement('span');
    bird.className = 'dove';
    bird.innerHTML = dove();
    const hgt = size * (40 / 64);
    bird.style.width = size + 'px';
    bird.style.height = hgt + 'px';
    bird.style.setProperty('--flap', rand(0.3, 0.38).toFixed(2) + 's');
    bird.style.setProperty('--flap-delay', (-Math.random()).toFixed(2) + 's');
    layer.appendChild(bird);

    // Each frame faces the way the bird is flying (the curve's direction).
    // A bird heading left is turned round, not mirrored: it is rotated to its
    // heading and flipped top to bottom, so its wings stay up and it flies
    // head first.
    const n = pts.length - 1;
    let prev = null;
    const frames = pts.map(([x, y], i) => {
      const t = i / n;
      const a0 = pts[Math.max(0, i - 1)], a1 = pts[Math.min(n, i + 1)];
      let ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]) * 180 / Math.PI;
      if (prev !== null) while (ang - prev > 180) ang -= 360;
      if (prev !== null) while (ang - prev < -180) ang += 360;
      prev = ang;
      // a climbing bird keeps its body nearly level and only lifts its head:
      // show about a third of the path's slope
      const level = dir > 0 ? 0 : (ang > 0 ? 180 : -180);
      const show = level + (ang - level) * 0.35;
      const s = 0.18 + 0.82 * Math.min(1, t * 1.6);          // small in the window, full size soon after
      return {
        transform: `translate(${(x - size / 2).toFixed(1)}px, ${(y - hgt * 0.6).toFixed(1)}px) rotate(${show.toFixed(1)}deg) scale(${s.toFixed(3)}, ${(dir * s).toFixed(3)})`,
        opacity: t < 0.08 ? t / 0.08 : t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1,
        offset: t,
      };
    });
    const anim = bird.animate(frames, {
      duration: rand(5600, 7000),
      delay,
      easing: 'cubic-bezier(.35,.1,.45,1)',
      fill: 'both',
    });
    anim.onfinish = () => bird.remove();
  }

  function flock(layer) {
    const count = 2 + Math.floor(Math.random() * 2);   // 2-3 doves
    let t = 0;
    for (let i = 0; i < count; i++) {
      launch(layer, t);
      t += rand(500, 1100);
    }
  }

  function setup(fig) {
    if (fig.querySelector('.doves')) return;
    const layer = document.createElement('div');
    layer.className = 'doves';
    layer.setAttribute('aria-hidden', 'true');
    fig.appendChild(layer);

    let visible = false, timer = 0;
    const next = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (visible && !document.hidden) flock(layer);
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

  const start = () => document.querySelectorAll('.church__figure').forEach(setup);
  // ?debug: window.__doves.fly(-1) sends one dove off to the left, fly(1) to the right
  if (/[?&]debug/.test(location.search)) {
    window.__doves = { fly: (d) => document.querySelectorAll('.doves').forEach((l) => launch(l, 0, d)) };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

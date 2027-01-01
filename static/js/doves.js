/* Little white doves fly out of the church tower's windows.

   The church painting (.church__figure, on the invitation and the save the
   date) gets an overlay. When the painting comes into view a few doves slip
   out of the three belfry windows one after another, flap their wings and
   fly off in a soft curve into the sky, growing a little as they come nearer
   and fading out. It repeats now and then while the painting is on screen.
   Nothing moves with prefers-reduced-motion.

   Window positions are fractions of the painting (static/img/church-*.webp). */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // the three arched belfry windows: x, y as fractions of the painting
  const WINDOWS = [[0.699, 0.38], [0.729, 0.38], [0.760, 0.38]];

  // a dove in side view, flying right; the two wings are separate paths
  const DOVE = `
    <svg viewBox="-30 -24 60 40" aria-hidden="true">
      <path class="dove__wing dove__wing--far" d="M-2 -2 C -6 -14, -1 -22, 8 -23 C 5 -16, 6 -8, 4 -1 Z"/>
      <path class="dove__body" d="M-24 2 L -15 -1 C -8 -4, 6 -4, 13 -3 C 16 -6, 21 -6, 23 -3 L 27 -2 L 23 0 C 21 3, 15 4, 11 4 C 4 6, -8 6, -15 3 Z"/>
      <path class="dove__wing dove__wing--near" d="M-4 -1 C -12 -12, -8 -22, 3 -24 C 1 -15, 4 -7, 3 0 Z"/>
    </svg>`;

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

  function launch(layer, delay) {
    const W = layer.clientWidth, H = layer.clientHeight;
    if (!W || !H) return;
    const [wx, wy] = WINDOWS[Math.floor(Math.random() * WINDOWS.length)];
    const x0 = wx * W, y0 = wy * H;
    const right = Math.random() < 0.72;          // most fly off over the Danube side
    const dir = right ? 1 : -1;
    const size = W * rand(0.075, 0.095);         // final wingspan, relative to the painting
    const dx = dir * W * rand(0.28, 0.5), dy = -H * rand(0.28, 0.42);
    const pts = curve(
      [x0, y0],
      [x0 + dir * W * 0.05, y0 - H * 0.02],      // slips out almost level
      [x0 + dx * 0.55, y0 + dy * 0.35],
      [x0 + dx, y0 + dy], 14);

    const dove = document.createElement('span');
    dove.className = 'dove';
    dove.innerHTML = DOVE;
    dove.style.width = size + 'px';
    dove.style.height = size * (40 / 60) + 'px';
    dove.style.setProperty('--flap', rand(0.2, 0.3).toFixed(2) + 's');
    dove.style.setProperty('--flap-delay', (-Math.random()).toFixed(2) + 's');
    layer.appendChild(dove);

    const n = pts.length - 1;
    const frames = pts.map(([x, y], i) => {
      const t = i / n;
      const s = 0.18 + 0.82 * Math.min(1, t * 1.6);          // small in the window, full size soon after
      const tilt = dir * (-8 - 10 * Math.sin(t * Math.PI));  // nose up while climbing
      return {
        transform: `translate(${(x - size / 2).toFixed(1)}px, ${(y - size / 3).toFixed(1)}px) scale(${dir * s}, ${s}) rotate(${tilt.toFixed(1)}deg)`,
        opacity: t < 0.08 ? t / 0.08 : t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1,
        offset: t,
      };
    });
    const anim = dove.animate(frames, {
      duration: rand(4200, 5600),
      delay,
      easing: 'cubic-bezier(.35,.1,.45,1)',
      fill: 'both',
    });
    anim.onfinish = () => dove.remove();
  }

  function flock(layer) {
    const count = 2 + Math.floor(Math.random() * 3);   // 2-4 doves
    let t = 0;
    for (let i = 0; i < count; i++) {
      launch(layer, t);
      t += rand(350, 900);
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
        if (visible) next(rand(9000, 15000));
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

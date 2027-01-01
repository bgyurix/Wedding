/* Falling cherry blossom petals on the invitation page: a few small petals
   drift down the screen, flutter and turn, and swirl gently away from the
   mouse. Coming from the opening page, a shower of petals continues the
   transition and fades out within ~9 seconds, leaving the calm few.

   Plain 2D canvas (no 3D library), so it stays light on phones. Petals never
   block clicks. Nothing runs for people who turned off animations, and it
   pauses when the tab is hidden. */

(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  if (!canvas.getContext) return;
  canvas.className = 'petals';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const overlay = (window.__petalsOverlay = window.__petalsOverlay || []);

  const small = window.matchMedia('(max-width: 700px)').matches;
  const STEADY = small ? 9 : 16; // petals always on screen
  const SHOWER = small ? 28 : 50; // extra petals when arriving from the opening page
  const AVOID = 90; // px: petals swirl away from the mouse within this distance

  /* ----- Petal pictures: drawn once, then reused ----- */

  // A sakura petal: narrow base, round blade, a small notch at the tip.
  // White with only a soft pink blush at the base, a faint centre vein and a
  // thin rosy edge, so the petals still show against the cream paper.
  const TONES = [
    ['#f3c3d1', '#ffffff'],
    ['#f6d2dc', '#fffafb'],
    ['#efb9c8', '#ffffff'],
    ['#f8dde5', '#fffdfd'],
  ];
  const SPRITE_W = 40;
  const SPRITE_H = 48;
  const sprites = TONES.map(([base, tip]) => {
    const c = document.createElement('canvas');
    c.width = SPRITE_W;
    c.height = SPRITE_H;
    const g = c.getContext('2d');
    const w = SPRITE_W;
    const h = SPRITE_H;
    g.beginPath();
    g.moveTo(w / 2, h - 2); // base
    g.bezierCurveTo(w * 0.1, h * 0.75, w * 0.02, h * 0.3, w * 0.25, h * 0.1);
    g.quadraticCurveTo(w * 0.38, 0, w * 0.47, h * 0.1); // left lobe
    g.lineTo(w / 2, h * 0.17); // notch
    g.lineTo(w * 0.53, h * 0.1);
    g.quadraticCurveTo(w * 0.62, 0, w * 0.75, h * 0.1); // right lobe
    g.bezierCurveTo(w * 0.98, h * 0.3, w * 0.9, h * 0.75, w / 2, h - 2);
    g.closePath();
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, base);
    grad.addColorStop(0.55, tip);
    grad.addColorStop(1, tip);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(205, 130, 155, 0.45)'; // edge
    g.lineWidth = 1;
    g.stroke();
    g.strokeStyle = 'rgba(200, 110, 140, 0.22)'; // centre vein
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(w / 2, h - 4);
    g.quadraticCurveTo(w * 0.52, h * 0.5, w / 2, h * 0.22);
    g.stroke();
    return c;
  });

  /* ----- Petals ----- */

  let width = 0;
  let height = 0;
  let dpr = 1;
  const petals = [];

  function makePetal(fromTop, extra) {
    return {
      x: Math.random() * width,
      // Shower petals start spread over the top of the screen; steady ones anywhere.
      y: extra ? -20 - height * 0.35 + Math.random() * height * 0.75 : fromTop ? -20 - Math.random() * height * 0.2 : Math.random() * height,
      vx: 0,
      vy: 0,
      size: (small ? 15 : 19) + Math.random() * (small ? 8 : 12), // px tall
      fall: extra ? 85 + Math.random() * 55 : 28 + Math.random() * 30, // px per second (the shower falls faster)
      sway: 18 + Math.random() * 26,
      swaySpeed: 0.6 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.6,
      flip: Math.random() * Math.PI * 2, // turning over in 3D
      flipSpeed: 1.2 + Math.random() * 2,
      sprite: sprites[(Math.random() * sprites.length) | 0],
      alpha: 0.85 + Math.random() * 0.15,
      extra, // shower petals are not replaced when they leave
    };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // Arriving from the opening page: a shower of petals continues the transition,
  // then fades out between SHOWER_FADE and SHOWER_END seconds.
  const SHOWER_FADE = 6;
  const SHOWER_END = 9;
  let fromOpening = false;
  try {
    fromOpening = sessionStorage.getItem('petal-shower') === '1';
    sessionStorage.removeItem('petal-shower');
  } catch { /* ignore */ }
  for (let i = 0; i < STEADY; i++) petals.push(makePetal(false, false));
  if (fromOpening) for (let i = 0; i < SHOWER; i++) petals.push(makePetal(true, true));

  /* ----- Mouse: petals swirl gently away ----- */

  const mouse = { x: -9999, y: -9999, vx: 0, vy: 0, t: 0 };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const now = performance.now();
    const dt = Math.max((now - mouse.t) / 1000, 0.008);
    if (now - mouse.t < 100) {
      mouse.vx = (e.clientX - mouse.x) / dt;
      mouse.vy = (e.clientY - mouse.y) / dt;
    }
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.t = now;
  }, { passive: true });
  document.addEventListener('mouseleave', () => { mouse.x = mouse.y = -9999; });

  /* ----- Loop ----- */

  let last = performance.now();
  let raf = 0;
  let time = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    time += dt;
    const mouseFresh = now - mouse.t < 120;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // other little animations (the church doves, static/js/doves.js) draw on
    // this same canvas, under the petals: no extra layer for the browser to
    // move, so nothing stutters when they fly
    for (const draw of overlay) draw(ctx, dpr, now);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;

    for (let i = petals.length - 1; i >= 0; i--) {
      const p = petals[i];

      // Mouse: a soft push away, plus a little of the mouse's own movement.
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const d = Math.hypot(dx, dy);
      if (d < AVOID && d > 0.5) {
        const k = (1 - d / AVOID) * 260 * dt;
        p.vx += (dx / d) * k;
        p.vy += (dy / d) * k;
        if (mouseFresh) {
          p.vx += mouse.vx * 0.04 * (1 - d / AVOID);
          p.vy += mouse.vy * 0.04 * (1 - d / AVOID);
          p.rotSpeed += (Math.random() - 0.5) * 0.6;
        }
      }
      p.vx *= Math.pow(0.15, dt); // pushes fade out
      p.vy *= Math.pow(0.15, dt);
      p.rotSpeed = Math.max(-3, Math.min(3, p.rotSpeed));

      p.x += (Math.sin(time * p.swaySpeed + p.phase) * p.sway * 0.9 + 10 + p.vx) * dt;
      p.y += (p.fall + p.vy) * dt;
      p.rot += p.rotSpeed * dt;
      p.flip += p.flipSpeed * dt;

      // Off screen: steady petals start again at the top; shower petals go.
      if (p.y > height + 30 || p.x > width + 40 || p.x < -40) {
        if (p.extra) {
          petals.splice(i, 1);
          continue;
        }
        Object.assign(p, makePetal(true, false), { y: -20 });
      }

      let fade = 1;
      if (p.extra) {
        if (time > SHOWER_END) {
          petals.splice(i, 1);
          continue;
        }
        fade = Math.min(1, (SHOWER_END - time) / (SHOWER_END - SHOWER_FADE));
      }

      const sx = 0.35 + 0.65 * Math.abs(Math.cos(p.flip)); // turning over
      const h = p.size;
      const w = (h * SPRITE_W) / SPRITE_H;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(sx, 1);
      ctx.globalAlpha = p.alpha * fade * (0.75 + 0.25 * sx); // a bit darker edge-on
      ctx.drawImage(p.sprite, -w / 2, -h / 2, w, h);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
})();

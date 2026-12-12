/* Hero arch magic: a light that follows the mouse along the arch, a few gold
   sparkles that fall off the arch frame (and a small burst when the frame is
   clicked or tapped), and a slight depth shift. Mouse effects only run on devices with a real mouse; nothing runs
   for people who turned off animations. Drawn on one <canvas>, and the animation
   loop only runs while there are sparkles on screen. */

(function () {
  'use strict';

  const hero = document.querySelector('.hero');
  const arch = hero && hero.querySelector('.arch');
  const canvas = hero && hero.querySelector('.hero__sparkles');
  if (!hero || !arch || !canvas || !canvas.getContext) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    canvas.remove();
    return;
  }

  const hasMouse = window.matchMedia('(hover: hover) and (pointer: fine)');
  const ctx = canvas.getContext('2d');

  // Metallic gold tones (each star also gets a bright core when drawn).
  const COLORS = ['#d4af37', '#c9a227', '#e2bc4f', '#b8912c', '#dcb544'];
  const MAX_PARTICLES = 40;
  const GLOW_RANGE = 150; // px from the arch line where the light starts to show

  let particles = [];
  let width = 0;
  let height = 0;
  let running = false;
  let lastMove = null;
  let lastGlint = 0;
  let pendingMove = null;
  let moveScheduled = false;

  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[(Math.random() * list.length) | 0];

  /* ---------------- Canvas size ---------------- */

  function resize() {
    const rect = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(hero);
  else window.addEventListener('resize', resize);
  resize();

  /* ---------------- Arch geometry ---------------- */

  // The arch is a half circle on top of two straight sides (its outline fades out
  // towards the bottom). Returns the closest point on that outline to (x, y),
  // the distance to it, the outward direction there, and how visible it is.
  function nearestOnArch(x, y) {
    const heroRect = hero.getBoundingClientRect();
    const r0 = arch.getBoundingClientRect();
    const left = r0.left - heroRect.left;
    const top = r0.top - heroRect.top;
    const w = r0.width;
    const h = r0.height;
    const radius = w / 2;
    const cx = left + radius;
    const cy = top + radius;

    let px;
    let py;
    let nx;
    let ny;
    if (y <= cy) {
      const dx = x - cx;
      const dy = y - cy;
      const len = Math.hypot(dx, dy) || 1;
      nx = dx / len;
      ny = dy / len;
      px = cx + nx * radius;
      py = cy + ny * radius;
    } else {
      const onLeft = x < cx;
      px = onLeft ? left : left + w;
      py = Math.min(y, top + h);
      nx = onLeft ? -1 : 1;
      ny = 0;
    }
    // Matches the CSS fade: fully visible in the top half, gone at the bottom.
    const fadeStart = top + h * 0.5;
    const visible = py <= fadeStart ? 1 : Math.max(0, 1 - (py - fadeStart) / (h * 0.5));
    return { x: px, y: py, nx, ny, dist: Math.hypot(x - px, y - py), visible, left, top };
  }

  /* ---------------- Particles ---------------- */

  function spawn(x, y, { speed = 1, spread = Math.PI * 2, angle = 0, size = 1, life = 1 } = {}) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    const a = angle + rand(-spread / 2, spread / 2);
    const v = rand(0.25, 1.1) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - rand(0, 0.35),
      age: 0,
      life: rand(800, 1500) * life,
      size: rand(5, 9) * size,
      rot: rand(0, Math.PI),
      spin: rand(-0.004, 0.004),
      color: pick(COLORS),
      star: Math.random() < 0.85, // 4-point star, otherwise a soft dot
      twinkle: rand(0.008, 0.02),
      phase: rand(0, Math.PI * 2),
    });
    if (!running) {
      running = true;
      lastFrame = performance.now();
      requestAnimationFrame(frame);
    }
  }

  function burst(x, y, count, strength = 2.4) {
    for (let i = 0; i < count; i++) spawn(x, y, { speed: strength, size: rand(0.8, 1.4), life: 1.2 });
  }

  function drawStar(p, s) {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? s : s * 0.26;
      const a = (i * Math.PI) / 4;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  let lastFrame = 0;
  function frame(now) {
    const dt = Math.min(48, now - lastFrame); // ms, capped so a background tab doesn't jump
    lastFrame = now;
    ctx.clearRect(0, 0, width, height);

    const step = dt / 16.67;
    particles = particles.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) return false;
      const t = p.age / p.life;

      // Drift, slow down, and fall a little like glitter.
      p.vx *= Math.pow(0.965, step);
      p.vy = p.vy * Math.pow(0.965, step) + 0.018 * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.rot += p.spin * dt;

      const grow = Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5); // pop in quickly
      const twinkle = 0.65 + 0.35 * Math.sin(p.phase + p.age * p.twinkle);
      const alpha = Math.min(1, Math.pow(1 - t, 1.1) * twinkle * 1.15);
      const s = p.size * grow * (1 - t * 0.35);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = 'rgba(232, 190, 80, 0.9)';
      ctx.shadowBlur = 7;
      if (p.star) {
        drawStar(p, s);
        // Bright core so it reads as shiny gold, not flat colour.
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff4cc';
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return true;
    });

    if (particles.length) requestAnimationFrame(frame);
    else {
      running = false;
      ctx.clearRect(0, 0, width, height);
    }
  }

  /* ---------------- Mouse ---------------- */

  function handleMove() {
    moveScheduled = false;
    const e = pendingMove;
    if (!e) return;
    const heroRect = hero.getBoundingClientRect();
    const x = e.clientX - heroRect.left;
    const y = e.clientY - heroRect.top;
    const now = performance.now();

    // How fast is the mouse moving? (px per ms)
    let speed = 0;
    if (lastMove && now - lastMove.t < 120) {
      const dx = x - lastMove.x;
      const dy = y - lastMove.y;
      const dist = Math.hypot(dx, dy);
      speed = dist / Math.max(1, now - lastMove.t);
    }
    lastMove = { x, y, t: now };

    // Depth: arch and names drift a few pixels with the mouse.
    hero.style.setProperty('--px', ((x / width - 0.5) * 2).toFixed(3));
    hero.style.setProperty('--py', ((y / height - 0.5) * 2).toFixed(3));

    // Light on the arch outline, strongest where the mouse is closest.
    const near = nearestOnArch(x, y);
    const strength = Math.max(0, 1 - near.dist / GLOW_RANGE) * near.visible;
    arch.style.setProperty('--gx', `${(near.x - near.left).toFixed(1)}px`);
    arch.style.setProperty('--gy', `${(near.y - near.top).toFixed(1)}px`);
    arch.style.setProperty('--glow', strength.toFixed(3));
    arch.style.setProperty('--lx', `${(x - near.left).toFixed(1)}px`);
    arch.style.setProperty('--ly', `${(y - near.top).toFixed(1)}px`);

    // A few gold glints fall off the arch where the mouse passes close to it
    // (rate-limited so it stays a light touch, a bit more when moving faster).
    const gap = speed > 0.6 ? 70 : 140; // ms between glints
    if (near.dist < 40 && near.visible > 0.25 && now - lastGlint > gap) {
      lastGlint = now;
      spawn(near.x + rand(-4, 4), near.y + rand(-4, 4), {
        angle: Math.atan2(near.ny, near.nx),
        spread: Math.PI * 0.8,
        speed: 0.6 + Math.min(speed, 2) * 0.3,
        size: rand(0.85, 1.2),
        life: 1.3,
      });
    }
  }

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !hasMouse.matches) return;
    pendingMove = e;
    if (!moveScheduled) {
      moveScheduled = true;
      requestAnimationFrame(handleMove);
    }
  });

  hero.addEventListener('pointerleave', () => {
    lastMove = null;
    hero.style.setProperty('--px', '0');
    hero.style.setProperty('--py', '0');
    arch.style.setProperty('--glow', '0');
  });

  // Click or tap on the arch frame: a small handful of gold sparkles.
  hero.addEventListener('pointerdown', (e) => {
    const rect = hero.getBoundingClientRect();
    const near = nearestOnArch(e.clientX - rect.left, e.clientY - rect.top);
    if (near.dist < 40 && near.visible > 0.25) burst(near.x, near.y, 7, 1.4);
  });
})();

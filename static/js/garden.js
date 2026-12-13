/* The 3D cherry blossom garden for the opening page (loaded by opening.js).

   A floating island of cherry blossom trees you can drag and fling: it keeps
   spinning with momentum and slows down with friction, the tilt springs back,
   each tree leans against the spin on its own spring, petals swirl with the
   spin and drift away from the cursor, and it turns slowly on its own when
   idle. Mouse wheel and arrow keys give it a push. enter() flies the camera
   into the blossoms and opens the invitation.

   Trees are generated in code (no 3D model files). The random generator is
   seeded, so everyone sees the same garden. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------------- The garden ---------------- */

export function startGarden({ canvas, opening, veil, hint, small, reduceMotion, goToInvitation }) {
  let entering = false;
  let stopped = false; // loop stopped for good (after Enter)

  // Seeded random (mulberry32): same trees on every visit.
  let seed = 1505_2027;
  const rng = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rand = (a, b) => a + rng() * (b - a);

  const BG = 0xf6eee4;
  canvas.style.cursor = 'grab';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 24, 48);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  const CAM_BASE = new THREE.Vector3(0, 4.8, 21);
  const LOOK = new THREE.Vector3(0, 4.3, 0);
  camera.position.copy(CAM_BASE);

  scene.add(new THREE.HemisphereLight(0xfff4ea, 0xcaa59a, 1.55));
  const sun = new THREE.DirectionalLight(0xffdcb4, 1.7);
  sun.position.set(-5, 9, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffd27a, 0.6); // warm gold rim from behind
  rim.position.set(4, 5, -8);
  scene.add(rim);

  /* ----- Island ----- */

  const island = new THREE.Group(); // this is what spins
  scene.add(island);

  const ISLAND_R = 5.2;
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND_R, ISLAND_R * 0.94, 0.5, 72, 1),
    new THREE.MeshStandardMaterial({ color: 0xe4e2cf, roughness: 1 }),
  );
  top.position.y = -0.25;
  island.add(top);

  // Rocky underside, tapering to a point, so it reads as a floating island.
  const rockGeo = new THREE.ConeGeometry(ISLAND_R * 0.94, 3.2, 40, 6);
  rockGeo.rotateX(Math.PI);
  const rp = rockGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const y = rp.getY(i);
    if (y > 1.55) continue; // keep the top rim exact
    const k = 1 + (rng() - 0.5) * 0.16;
    rp.setX(i, rp.getX(i) * k);
    rp.setZ(i, rp.getZ(i) * k);
  }
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xc9b3a0, roughness: 1, flatShading: true }));
  rock.position.y = -0.5 - 1.6;
  island.add(rock);

  /* ----- Shared geometry and materials ----- */

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4f3a33, roughness: 0.92 });
  const blossomGeo = new THREE.IcosahedronGeometry(1, 0);
  const blossomMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xf7c6d4, emissiveIntensity: 0.34 });
  const PINKS = [0xf7c9d6, 0xf2b3c6, 0xfadbe4, 0xffeef3, 0xeaa0b7, 0xf5bfd0].map((c) => new THREE.Color(c));

  // A petal: teardrop with a notch at the tip, slightly cupped.
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.quadraticCurveTo(0.62, 0.34, 0.4, 0.92);
  petalShape.lineTo(0, 0.78);
  petalShape.lineTo(-0.4, 0.92);
  petalShape.quadraticCurveTo(-0.62, 0.34, 0, 0);
  const petalGeo = new THREE.ShapeGeometry(petalShape, 5);
  petalGeo.translate(0, -0.46, 0);
  const pp = petalGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getX(i) * pp.getX(i) * 0.7);
  petalGeo.computeVertexNormals();
  const petalMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xf3c4d1, emissiveIntensity: 0.22, side: THREE.DoubleSide });

  // Soft round shadow under each tree (a painted texture, no real-time shadows).
  const shadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(120, 80, 80, 0.32)');
    grd.addColorStop(1, 'rgba(120, 80, 80, 0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });

  /* ----- Trees ----- */

  const UP = new THREE.Vector3(0, 1, 0);
  const tmpQ = new THREE.Quaternion();
  const dummy = new THREE.Object3D();

  function makeTree(scale, depth) {
    const tubes = [];
    const blobs = []; // { p, s }

    function cluster(at, size, count) {
      for (let i = 0; i < count; i++) {
        const p = at.clone().add(new THREE.Vector3(rand(-1, 1), rand(-0.6, 0.8), rand(-1, 1)).multiplyScalar(size * 0.9));
        blobs.push({ p, s: size * rand(0.55, 1) });
      }
    }

    function branch(start, dir, len, r, level) {
      const end = start.clone().addScaledVector(dir, len);
      const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(rand(-1, 1), rand(-0.5, 0.5), rand(-1, 1)).multiplyScalar(len * 0.12));
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      tubes.push(new THREE.TubeGeometry(curve, 4, r, 6, false));

      if (level === 0) {
        cluster(end, 0.42 * scale, small ? 4 : 6);
        return;
      }
      if (level <= 2) cluster(end, 0.34 * scale, 3);

      const n = level >= depth - 1 ? 2 : rng() < 0.55 ? 2 : 3;
      for (let i = 0; i < n; i++) {
        // Spread out wide (sakura shape), with outer branches drooping a little.
        const axis = new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize();
        const nd = dir.clone().applyAxisAngle(axis, rand(0.38, 0.78));
        nd.applyAxisAngle(UP, (i / n) * Math.PI * 2 + rand(-0.5, 0.5));
        nd.y += level >= depth - 2 ? 0.18 : -0.08;
        nd.normalize();
        branch(end, nd, len * rand(0.68, 0.82), r * 0.64, level - 1);
      }
    }

    const trunkDir = new THREE.Vector3(rand(-0.12, 0.12), 1, rand(-0.12, 0.12)).normalize();
    branch(new THREE.Vector3(0, -0.05, 0), trunkDir, 1.55 * scale, 0.16 * scale, depth);

    const tree = new THREE.Group();
    tree.add(new THREE.Mesh(mergeGeometries(tubes), barkMat));
    tubes.forEach((g) => g.dispose());

    const canopy = new THREE.InstancedMesh(blossomGeo, blossomMat, blobs.length);
    blobs.forEach((b, i) => {
      dummy.position.copy(b.p);
      dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      dummy.scale.set(b.s, b.s * 0.82, b.s);
      dummy.updateMatrix();
      canopy.setMatrixAt(i, dummy.matrix);
      canopy.setColorAt(i, PINKS[(rng() * PINKS.length) | 0]);
    });
    tree.add(canopy);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.scale.setScalar(4.2 * scale);
    tree.add(shadow);
    return tree;
  }

  // One big tree in the middle, smaller ones around it.
  const layout = [{ r: 0, a: 0, s: 1.25 }];
  const ring = small ? 4 : 6;
  for (let i = 0; i < ring; i++) layout.push({ r: rand(3.1, 3.8), a: (i / ring) * Math.PI * 2 + rand(-0.25, 0.25), s: rand(0.72, 0.9) });

  const trees = layout.map(({ r, a, s }, i) => {
    // pivot turns to face outwards; holder leans sideways (along the spin direction).
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    const holder = new THREE.Group();
    holder.position.set(0, 0, r);
    const tree = makeTree(s, small ? (i === 0 ? 6 : 5) : 6);
    tree.rotation.y = rng() * Math.PI * 2;
    holder.add(tree);
    pivot.add(holder);
    island.add(pivot);
    // Spring constants differ a little per tree so they don't move in lockstep.
    return { holder, r, lean: 0, leanV: 0, k: rand(26, 34), phase: rng() * 6.28 };
  });

  // Fallen petals lying on the island (they spin with it).
  const GROUND_PETALS = small ? 160 : 320;
  const ground = new THREE.InstancedMesh(petalGeo, petalMat, GROUND_PETALS);
  for (let i = 0; i < GROUND_PETALS; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * (ISLAND_R - 0.25);
    dummy.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    dummy.rotation.set(-Math.PI / 2 + rand(-0.2, 0.2), 0, rng() * 6.28);
    dummy.scale.setScalar(rand(0.1, 0.16));
    dummy.updateMatrix();
    ground.setMatrixAt(i, dummy.matrix);
    ground.setColorAt(i, PINKS[(rng() * PINKS.length) | 0]);
  }
  island.add(ground);

  /* ----- Falling petals (world space) ----- */

  const N = reduceMotion ? 0 : small ? 380 : 900;
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, Math.max(N, 1));
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  petals.count = N;
  scene.add(petals);

  const P = [];
  function spawnPetal(p, anyHeight) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 9;
    p.x = Math.cos(a) * r;
    p.z = Math.sin(a) * r * 0.8;
    p.y = anyHeight ? Math.random() * 9 - 1 : 8 + Math.random() * 2;
    p.vx = 0; p.vy = -0.4; p.vz = 0;
    p.rx = Math.random() * 6.28; p.ry = Math.random() * 6.28; p.rz = Math.random() * 6.28;
    p.spin = 0.6 + Math.random() * 1.8;
    p.fall = 0.3 + Math.random() * 0.45;
    p.ph = Math.random() * 6.28;
    p.size = 0.09 + Math.random() * 0.08;
    return p;
  }
  for (let i = 0; i < N; i++) {
    P.push(spawnPetal({}, true));
    petals.setColorAt(i, PINKS[(Math.random() * PINKS.length) | 0]);
  }

  /* ---------------- Momentum state ---------------- */

  const S = {
    rotY: -0.6, // starts turned and spins into place (see velY)
    velY: 2.4,
    rotX: 0.06,
    velX: 0,
    restX: 0.06,
    dragging: false,
    lastInput: performance.now(),
  };
  const FRICTION = 0.8;   // how fast a fling slows down (per second): lower = longer glide
  const IDLE_SPIN = 0.2;  // rad/s when nobody touches it
  const MAX_SPIN = 5.5;   // rad/s cap, so a hard fling feels heavy, not frantic
  const IDLE_AFTER = 2000; // ms without input before the slow auto-spin
  const TILT_K = 40;
  const TILT_C = 2 * Math.sqrt(TILT_K) * 0.55; // slightly bouncy spring
  const SENS = 0.0048;    // radians per pixel dragged

  const samples = [];
  let dragStart = null;
  const pointerNdc = new THREE.Vector2(9, 9);
  let pointerActive = false;
  let interacted = false;

  function markInteracted() {
    if (interacted) return;
    interacted = true;
    hint.classList.add('is-gone');
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (entering || e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-dragging');
    S.dragging = true;
    dragStart = { x: e.clientX, y: e.clientY, rotY: S.rotY, rotX: S.rotX };
    samples.length = 0;
    samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
  });

  window.addEventListener('pointermove', (e) => {
    pointerNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pointerActive = e.pointerType === 'mouse' || S.dragging;
    if (!S.dragging) return;
    const t = performance.now();
    S.lastInput = t;
    samples.push({ x: e.clientX, y: e.clientY, t });
    while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
    S.rotY = dragStart.rotY + (e.clientX - dragStart.x) * SENS;
    S.rotX = THREE.MathUtils.clamp(dragStart.rotX + (e.clientY - dragStart.y) * SENS * 0.4, -0.22, 0.42);
    if (Math.abs(e.clientX - dragStart.x) > 6) markInteracted();
  });

  function release(e) {
    if (!S.dragging) return;
    S.dragging = false;
    canvas.classList.remove('is-dragging');
    if (e && e.pointerType !== 'mouse') pointerActive = false;
    // Release speed measured over the last ~100 ms (smoother than one event).
    const now = performance.now();
    while (samples.length > 2 && now - samples[0].t > 100) samples.shift();
    if (samples.length > 1 && now - samples.at(-1).t < 80) {
      const a = samples[0];
      const b = samples.at(-1);
      const dt = Math.max((b.t - a.t) / 1000, 0.008);
      S.velY = THREE.MathUtils.clamp(((b.x - a.x) / dt) * SENS, -MAX_SPIN, MAX_SPIN);
      S.velX = THREE.MathUtils.clamp(((b.y - a.y) / dt) * SENS * 0.4, -1.2, 1.2);
    } else {
      S.velY = 0; // held still before letting go
      S.velX = 0;
    }
    S.lastInput = now;
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) pointerActive = false; });

  window.addEventListener('wheel', (e) => {
    if (entering) return;
    S.velY = THREE.MathUtils.clamp(S.velY + (e.deltaY + e.deltaX) * 0.006, -MAX_SPIN, MAX_SPIN);
    S.lastInput = performance.now();
    markInteracted();
  }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (entering || document.activeElement?.closest('.lang')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      S.velY = THREE.MathUtils.clamp(S.velY + (e.key === 'ArrowLeft' ? -1.6 : 1.6), -MAX_SPIN, MAX_SPIN);
      S.lastInput = performance.now();
      markInteracted();
    }
  });

  /* ---------------- Per-frame updates ---------------- */

  function stepIsland(dt, now) {
    if (!S.dragging) {
      const idle = now - S.lastInput > IDLE_AFTER;
      if (idle) {
        const target = Math.sign(S.velY || 1) * IDLE_SPIN;
        S.velY += (target - S.velY) * (1 - Math.exp(-0.7 * dt)); // ease into auto-spin
      } else {
        S.velY *= Math.exp(-FRICTION * dt); // frame-rate-independent friction
      }
      S.rotY += S.velY * dt;

      const a = -TILT_K * (S.rotX - S.restX) - TILT_C * S.velX; // tilt springs back
      S.velX += a * dt;
      S.rotX = THREE.MathUtils.clamp(S.rotX + S.velX * dt, -0.22, 0.42);
    }
    island.rotation.set(S.rotX, S.rotY, 0);
  }

  // Spin speed felt by the trees and petals (while dragging: from the samples).
  function currentSpin(now) {
    if (!S.dragging) return S.velY;
    if (samples.length < 2 || now - samples.at(-1).t > 80) return 0;
    const a = samples[0];
    const b = samples.at(-1);
    return ((b.x - a.x) / Math.max((b.t - a.t) / 1000, 0.008)) * SENS;
  }

  let smoothSpin = 0;
  function stepTrees(dt, t, spin) {
    smoothSpin += (spin - smoothSpin) * (1 - Math.exp(-10 * dt));
    for (const tr of trees) {
      // Lean against the spin (inertia), more for trees further out; springy wobble.
      const target = THREE.MathUtils.clamp(smoothSpin * (0.02 + tr.r * 0.008), -0.2, 0.2)
        + Math.sin(t * 0.9 + tr.phase) * 0.012;
      const a = -tr.k * (tr.lean - target) - 4.5 * tr.leanV;
      tr.leanV += a * dt;
      tr.lean += tr.leanV * dt;
      tr.holder.rotation.z = tr.lean;
    }
  }

  const ray = new THREE.Raycaster();
  const rayO = new THREE.Vector3();
  const rayD = new THREE.Vector3();

  function stepPetals(dt, t, spin) {
    if (!N) return;
    let useRay = pointerActive && !entering;
    if (useRay) {
      ray.setFromCamera(pointerNdc, camera);
      rayO.copy(ray.ray.origin);
      rayD.copy(ray.ray.direction);
    }
    const blend = 1 - Math.exp(-1.8 * dt);
    const wind = entering ? 1.6 : 0.18;
    const R = 1.5;

    for (let i = 0; i < N; i++) {
      const p = P[i];
      // Swirl with the island: tangential velocity = spin × radius (partly carried).
      const swirlX = spin * p.z * 0.55;
      const swirlZ = -spin * p.x * 0.55;
      const tx = wind + Math.sin(t * 0.8 + p.ph) * 0.28 + swirlX;
      const tz = Math.cos(t * 0.6 + p.ph) * 0.2 + swirlZ;
      const ty = -p.fall - (entering ? 0.6 : 0);
      p.vx += (tx - p.vx) * blend;
      p.vy += (ty - p.vy) * blend;
      p.vz += (tz - p.vz) * blend;

      // Cursor repel: push away from the line under the pointer.
      if (useRay) {
        const wx = p.x - rayO.x;
        const wy = p.y - rayO.y;
        const wz = p.z - rayO.z;
        const along = wx * rayD.x + wy * rayD.y + wz * rayD.z;
        if (along > 0) {
          const dx = wx - rayD.x * along;
          const dy = wy - rayD.y * along;
          const dz = wz - rayD.z * along;
          const d = Math.hypot(dx, dy, dz);
          if (d < R && d > 1e-4) {
            const f = (1 - d / R) ** 2 * 26 * dt;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
            p.vz += (dz / d) * f;
          }
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const speed = Math.min(4, Math.hypot(p.vx, p.vz));
      p.rx += p.spin * dt * (1 + speed);
      p.ry += p.spin * 0.7 * dt;
      p.rz += p.spin * 0.4 * dt;

      if (p.y < -3 || Math.abs(p.x) > 14 || Math.abs(p.z) > 12) spawnPetal(p, false);

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  }

  // Camera: gentle parallax with the mouse, slow float when idle.
  const camTarget = new THREE.Vector3();
  const lookNow = LOOK.clone();
  function stepCamera(dt, t) {
    const px = pointerActive && !S.dragging ? pointerNdc.x : 0;
    const py = pointerActive && !S.dragging ? pointerNdc.y : 0;
    camTarget.set(CAM_BASE.x + px * 0.7, CAM_BASE.y + py * 0.35 + Math.sin(t * 0.5) * 0.08, CAM_BASE.z);
    camera.position.lerp(camTarget, 1 - Math.exp(-2.5 * dt));
    camera.lookAt(lookNow);
  }

  /* ---------------- Enter transition ---------------- */

  let enterStart = 0;
  const enterFrom = new THREE.Vector3();
  const enterTo = new THREE.Vector3(0, 4.6, 3.2); // into the big tree's canopy
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

  function stepEnter(now) {
    const k = Math.min((now - enterStart) / 1700, 1);
    const e = ease(k);
    camera.position.lerpVectors(enterFrom, enterTo, e);
    lookNow.lerpVectors(LOOK, new THREE.Vector3(0, 4.9, 0), e);
    camera.fov = 36 + 14 * e;
    camera.updateProjectionMatrix();
    camera.lookAt(lookNow);
    if (k > 0.55) veil.classList.add('is-on');
    if (k === 1 && !stopped) {
      stopped = true;
      renderer.setAnimationLoop(null);
      goToInvitation();
    }
  }

  function enter() {
    if (entering) return;
    entering = true;
    markInteracted();
    opening.classList.add('is-leaving');
    if (reduceMotion) {
      veil.classList.add('is-on');
      setTimeout(goToInvitation, 500);
      return;
    }
    S.velY = Math.min(MAX_SPIN, S.velY + 1.8); // a last happy spin and a gust of petals
    enterFrom.copy(camera.position);
    enterStart = performance.now();
  }

  // Coming back with the Back button (page restored from memory): start fresh.
  function reset() {
    entering = false;
    stopped = false;
    veil.classList.remove('is-on');
    opening.classList.remove('is-leaving');
    camera.fov = 36;
    camera.updateProjectionMatrix();
    camera.position.copy(CAM_BASE);
    lookNow.copy(LOOK);
    camera.lookAt(lookNow);
    if (reduceMotion) renderer.render(scene, camera);
    else {
      clock.getDelta();
      renderer.setAnimationLoop(frame);
    }
  }

  /* ---------------- Loop ---------------- */

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // On tall phone screens, step back so the whole island fits.
    const portrait = w / h < 0.8;
    CAM_BASE.set(0, portrait ? 5.2 : 4.8, portrait ? 34 : 21);
    if (!entering) camera.position.copy(CAM_BASE);
    camera.updateProjectionMatrix();
    camera.lookAt(lookNow);
    if (reduceMotion) renderer.render(scene, camera);
  }
  window.addEventListener('resize', resize);
  resize();

  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 1 / 30);
    const t = clock.elapsedTime;
    const now = performance.now();
    stepIsland(dt, now);
    const spin = currentSpin(now);
    stepTrees(dt, t, spin);
    stepPetals(dt, t, spin);
    if (entering) stepEnter(now);
    else stepCamera(dt, t);
    renderer.render(scene, camera);
  }

  if (reduceMotion) {
    // One still picture; dragging still turns it (no momentum, no petals).
    S.rotY = 0.35;
    S.velY = 0;
    island.rotation.set(S.restX, S.rotY, 0);
    renderer.render(scene, camera);
    window.addEventListener('pointermove', () => {
      if (!S.dragging) return;
      island.rotation.set(S.rotX, S.rotY, 0);
      renderer.render(scene, camera);
    });
  } else {
    renderer.setAnimationLoop(frame);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        renderer.setAnimationLoop(null);
      } else if (!stopped) {
        clock.getDelta(); // no jump after coming back
        renderer.setAnimationLoop(frame);
      }
    });
  }

  // For testing only: open the page with ?debug to inspect the state.
  if (new URLSearchParams(location.search).has('debug')) {
    window.__garden = { S, island, trees, camera, petals, renderer };
  }

  requestAnimationFrame(() => canvas.classList.add('is-ready'));
  return { enter, reset };
}

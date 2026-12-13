/* The opening scene: cherry blossoms (open flowers, half-open flowers and
   buds) floating across the whole screen, with the "object momentum" feel of
   the lusion.co hero. Loaded by opening.js.

   How it moves:
   - Every flower has its own resting spot somewhere on the screen and floats
     gently around it. A spring brings it back there after a push.
   - Velocity halves every ~0.43 s, so a pushed flower comes back in ~0.5 s with
     a little overshoot.
   - Flowers bump into their neighbours (soft hits), so a push travels on.
   - The cursor is a thin invisible rod pointing into the screen. A still cursor
     only nudges flowers gently aside (no bouncing); a moving cursor shoves the
     flowers it touches, harder for faster moves, and sets them tumbling.
   - A click or tap blasts away the flowers near it. Enter blasts them all
     away and opens the invitation.

   No physics library and no 3D model files: the flowers are built in code. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ---------------- Petal surface: fine veins ---------------- */

// A small painted texture: thin veins fanning out from the petal base, used for
// colour (faint pink lines) and as a bump map (the light catches them).
function makeVeinTexture() {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Canvas bottom = petal base (texture v = 0), top = petal tip.
  for (let k = 0; k < 26; k++) {
    const endX = (k / 25) * S;
    const midX = S / 2 + (endX - S / 2) * 0.55 + (rnd() - 0.5) * 10;
    g.strokeStyle = `rgba(226, 128, 158, ${0.16 + rnd() * 0.14})`;
    g.lineWidth = 0.8 + rnd() * 0.9;
    g.beginPath();
    g.moveTo(S / 2 + (rnd() - 0.5) * 8, S);
    g.quadraticCurveTo(midX, S * 0.5, endX + (rnd() - 0.5) * 8, 0);
    g.stroke();
    // a short side branch near the tip
    if (rnd() < 0.6) {
      const y = S * (0.15 + rnd() * 0.25);
      const x = S / 2 + (endX - S / 2) * (1 - y / S) * 0.9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rnd() - 0.5) * 30, y - 18 - rnd() * 18);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ---------------- The flower ---------------- */

const lerp = (a, b, t) => a + (b - a) * t;

// Builds one kind of blossom. open = 1 is a fully open flower, 0 a closed bud.
// Facing +Z, radius ~1 when open. Returns geometries + materials for
// three InstancedMeshes: petals, core (centre and sepals) and anthers.
function makeSakuraFlower({ lite = false, seed = 7, open = 1, veins = null } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const closed = 1 - open;
  // Like Somei-yoshino: pink near the base, almost white towards the edge.
  // Buds are a deeper pink.
  const PINK = new THREE.Color(0xe7819f).lerp(new THREE.Color(0xd65a7c), closed);
  const BLUSH = new THREE.Color(0xf7cdd9).lerp(new THREE.Color(0xec93ad), closed);
  const WHITE = new THREE.Color(0xfffafb).lerp(new THREE.Color(0xf6bfd0), closed * 0.85);
  const EDGE = new THREE.Color(0xfff3f6);

  // A grid "blade" bent by a function: used for petals and sepals.
  function grid(nx, ny, place) {
    const pos = [];
    const col = [];
    const uv = [];
    const idx = [];
    const c = new THREE.Color();
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = Math.sin((((i / nx) * 2 - 1) * Math.PI) / 2); // across: -1..1, denser at the edges
        const t = j / ny; // along: 0..1
        pos.push(...place(u, t, c));
        col.push(c.r, c.g, c.b);
        uv.push(0.5 + u * 0.5, t);
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        const d = a + nx + 1;
        idx.push(a, a + 1, d, a + 1, d + 1, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // A petal: narrow base, wide rounded blade with a clear V notch at the tip,
  // gently cupped, a soft wave along its length and finely crinkled edges.
  function petal(nx = lite ? 10 : 18, ny = lite ? 8 : 16, L = 1, W = 0.4) {
    const phase = rnd() * 6.28;
    return grid(nx, ny, (u, t, c) => {
      const width = 0.14 + 0.86 * Math.sin((Math.PI / 2) * Math.min(1, t / 0.6)); // narrow claw -> wide blade
      const x = u * W * width;
      const wobble = 1 + 0.03 * Math.sin(u * 6 + phase); // slightly uneven outline
      const notch = 0.17 * Math.max(0, 1 - Math.abs(u) / 0.2) ** 1.6; // V notch at the tip
      const tipY = L * wobble * (0.66 + 0.34 * Math.sqrt(1 - u * u) - notch);
      const edge = Math.abs(u) ** 5; // 0 in the middle, 1 at the edge
      const crinkle = 0.022 * Math.sin(t * 22 + phase) * edge * t; // fine crinkles near the edge
      const cup = 0.26 * W * u * u * (0.35 + t); // cupped across the width
      const wave = 0.035 * Math.sin(Math.PI * t * 1.6 + phase * 0.3); // soft wave along the length
      const curl = 0.12 * t * t * L; // tip turns up a little
      c.copy(PINK).lerp(BLUSH, Math.min(1, t / 0.28)).lerp(WHITE, Math.max(0, (t - 0.28) / 0.6));
      c.lerp(EDGE, edge * t * 0.6); // the thin edge looks lighter
      return [x, t * tipY, cup + wave + curl + crinkle];
    });
  }

  // A sepal: the small pointed reddish leaf behind each petal.
  function sepal(L, W) {
    const base = new THREE.Color(0x8c7a4c);
    const tip = new THREE.Color(0xb0606f);
    return grid(lite ? 3 : 5, lite ? 3 : 5, (u, t, c) => {
      const x = u * W * Math.sin((Math.PI / 2) * Math.min(1, t / 0.3)) * (1 - t) ** 0.8;
      c.copy(base).lerp(tip, Math.min(1, t * 1.4));
      return [x, t * L, 0.25 * W * u * u];
    });
  }

  // Petals: open flowers spread into a shallow bowl; buds close into a cone.
  const petals = [];
  const L = lerp(0.58, 1, open);
  const W = lerp(0.3, 0.4, open);
  for (let k = 0; k < 5; k++) {
    const g = petal(undefined, undefined, L * (0.94 + rnd() * 0.1), W);
    g.translate(0, 0.06, 0);
    g.rotateX(lerp(1.32, 0.34, open) + rnd() * 0.14);
    g.rotateY((rnd() - 0.5) * (0.14 + closed * 0.3)); // a little irregular
    g.rotateZ((k / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.16);
    petals.push(g);
  }
  const petalGeo = mergeGeometries(petals);
  petals.forEach((g) => g.dispose());

  const tint = (g, hex) => {
    const c = new THREE.Color(hex);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const strip = (g) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    g.deleteAttribute('uv');
    return g.index ? g.toNonIndexed() : g;
  };

  const coreParts = [];
  const anthers = [];

  // Sepals behind the petals: bent back on open flowers, hugging on buds.
  for (let k = 0; k < 5; k++) {
    const g = sepal(lerp(0.26, 0.2, open), 0.085);
    g.translate(0, 0.05, 0);
    g.rotateX(lerp(1.0, -0.45, open));
    g.rotateZ((k / 5 + 0.1) * Math.PI * 2);
    g.translate(0, 0, -0.06);
    coreParts.push(g);
  }
  // The small cup (calyx tube) at the back. No stem.
  const cup = new THREE.CylinderGeometry(0.1, 0.035, 0.22, lite ? 6 : 10, 1, false);
  cup.rotateX(Math.PI / 2);
  cup.translate(0, 0, -0.09);
  coreParts.push(tint(cup, 0xb4596c));

  if (open > 0.3) {
    // Centre: deep pink disc, filaments with golden pollen tips, a pale pistil.
    const disc = new THREE.SphereGeometry(0.11, lite ? 8 : 12, lite ? 4 : 6);
    disc.scale(1, 1, 0.45);
    disc.translate(0, 0, 0.02);
    coreParts.push(tint(disc, 0xc0436b));
    const N = Math.round((lite ? 12 : 26) * (open > 0.8 ? 1 : 0.6));
    const up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + rnd() * 0.2;
      const len = (0.26 + rnd() * 0.12) * lerp(0.7, 1, open);
      const spread = (0.55 + rnd() * 0.25) * lerp(0.5, 1, open);
      const dir = new THREE.Vector3(Math.cos(a) * Math.sin(spread), Math.sin(a) * Math.sin(spread), Math.cos(spread));
      const base = new THREE.Vector3(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.03);
      const tip = base.clone().addScaledVector(dir, len);
      const fil = new THREE.CylinderGeometry(0.005, 0.008, len, 3, 1, true);
      fil.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
      const mid = base.clone().addScaledVector(dir, len / 2);
      fil.translate(mid.x, mid.y, mid.z);
      coreParts.push(tint(fil, 0xf6dbe2));
      const an = new THREE.IcosahedronGeometry(0.022, lite ? 0 : 1);
      an.scale(1, 0.75, 0.75);
      an.translate(tip.x, tip.y, tip.z);
      anthers.push(an);
    }
    const pistil = new THREE.CylinderGeometry(0.008, 0.012, 0.3, 4, 1, true);
    pistil.rotateX(Math.PI / 2);
    pistil.translate(0, 0, 0.17);
    coreParts.push(tint(pistil, 0xd9e0a8));
  }

  const coreGeo = mergeGeometries(coreParts.map(strip));
  const antherGeo = anthers.length ? mergeGeometries(anthers.map(strip)) : null;

  const veinMaps = veins ? { map: veins, bumpMap: veins, bumpScale: 0.6 } : {};
  const petalMat = lite
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xf6c6d3, emissiveIntensity: 0.14, ...veinMaps })
    : new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      ...veinMaps,
      roughness: 0.6,
      side: THREE.DoubleSide,
      sheen: 1,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(0xffdbe6), // velvety rim light, like real petals
      clearcoat: 0.08,
      clearcoatRoughness: 0.6, // only a whisper of gloss
      emissive: 0xf8cdd9,
      emissiveIntensity: 0.16, // light shining through the thin petal
    });

  return {
    geometries: { petals: petalGeo, core: coreGeo, anthers: antherGeo },
    materials: {
      petals: petalMat,
      core: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide }),
      anthers: new THREE.MeshStandardMaterial({ color: 0xe6b64e, metalness: 0.35, roughness: 0.45 }), // pollen, softly golden
    },
    petal,
  };
}

/* ---------------- The scene ---------------- */

export function startGarden({ canvas, opening, veil, hint, small, reduceMotion, goToInvitation }) {
  let entering = false;
  let stopped = false;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: window.devicePixelRatio < 2, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0); // the cream gradient comes from CSS
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps pastels from going grey

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // soft studio reflections
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff0e0, 1.2);
  key.position.set(4, 6, 8);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 120);
  const TAN = Math.tan(THREE.MathUtils.degToRad(12.5));
  let camZ = 26;
  let halfW = 1;
  let halfH = 1;

  /* ----- Flowers: three kinds ----- */

  const veins = makeVeinTexture();
  // r = collision radius at scale 1. Counts: desktop / phone.
  const KINDS = [
    { open: 1, r: 0.92, count: small ? 17 : 32, seed: 7 },
    { open: 0.55, r: 0.7, count: small ? 9 : 15, seed: 19 },
    { open: 0, r: 0.42, count: small ? 6 : 11, seed: 31 },
  ];
  const MIDDLE = small ? 5 : 10; // extra flowers placed behind the names
  // Petal tints (multiplied with each petal's own gradient): pink, blush, white.
  const TINTS = [0xf4b6c6, 0xfbe3ea, 0xffffff, 0xfbe3ea, 0xffffff, 0xf7c9d5, 0xfbe3ea, 0xffffff].map((c) => new THREE.Color(c));

  const bodies = [];
  const kinds = KINDS.map((k) => {
    const f = makeSakuraFlower({ lite: small, seed: k.seed, open: k.open, veins });
    const meshes = ['petals', 'core', 'anthers']
      .filter((part) => f.geometries[part])
      .map((part) => {
        const m = new THREE.InstancedMesh(f.geometries[part], f.materials[part], k.count);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(m);
        return m;
      });
    return { ...k, flower: f, meshes };
  });

  kinds.forEach((k, ki) => {
    for (let i = 0; i < k.count; i++) {
      const sc = 0.88 + Math.random() * 0.2;
      const r = k.r * sc;
      bodies.push({
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        w: new THREE.Vector3(), // spin (axis × rad/s)
        idleW: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).setLength(0.15 + Math.random() * 0.25),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28)),
        home: new THREE.Vector3(),
        hx: 0, // resting spot as a share of the screen (-1..1)
        hy: 0,
        hz: 0, // depth
        ph: Math.random() * 6.28, // float phase
        s: sc,
        r,
        m: r * r * r, // mass grows with volume
        kind: ki,
        idx: i,
      });
      k.meshes[0].setColorAt(i, TINTS[(i + ki * 3) % TINTS.length]);
    }
  });

  // Resting spots spread over the whole screen, evenly but not on a grid
  // ("best candidate" sampling), plus a few extra right behind the names,
  // where they sit a little further back.
  function layoutHomes() {
    const aspect = window.innerWidth / window.innerHeight;
    const placed = [];
    const order = bodies.slice().sort(() => Math.random() - 0.5);
    order.forEach((b, n) => {
      // The last MIDDLE flowers fill in the area behind the names.
      const middle = n >= order.length - MIDDLE;
      let best = null;
      let bestD = -1;
      for (let c = 0; c < 40; c++) {
        const hx = (Math.random() * 2 - 1) * (middle ? 0.45 : 0.94);
        const hy = (Math.random() * 2 - 1) * (middle ? 0.55 : 0.92);
        const inText = Math.abs(hx) < 0.42 && Math.abs(hy) < 0.5;
        let d = Infinity;
        for (const o of placed) d = Math.min(d, Math.hypot((hx - o.hx) * aspect, hy - o.hy));
        if (d > bestD) { bestD = d; best = { hx, hy, inText }; }
      }
      b.hx = best.hx;
      b.hy = best.hy;
      b.hz = -2.5 + Math.random() * 4 - (best.inText ? 1 : 0); // a little further back behind the names
      placed.push(best);
    });
  }
  layoutHomes();

  /* ----- Drifting petals in the background ----- */

  const loose = kinds[0].flower.petal(4, 5);
  loose.translate(0, -0.5, 0);
  const DRIFT = reduceMotion ? 0 : small ? 50 : 100;
  const drift = new THREE.InstancedMesh(loose, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), Math.max(DRIFT, 1));
  drift.count = DRIFT;
  drift.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(drift);
  const D = [];
  for (let i = 0; i < DRIFT; i++) {
    D.push({
      x: (Math.random() - 0.5) * 2,
      y: (Math.random() - 0.5) * 2,
      z: -6 - Math.random() * 10,
      fall: 0.25 + Math.random() * 0.35,
      sway: Math.random() * 6.28,
      rx: Math.random() * 6.28,
      ry: Math.random() * 6.28,
      spin: 0.4 + Math.random() * 1.2,
      size: 0.2 + Math.random() * 0.12,
    });
  }

  /* ---------------- Physics ---------------- */

  const SPRING = 6;           // pull back to the resting spot (per second²)
  const DAMP_BASE = 0.2;      // velocity × 0.2 per second: halves every ~0.43 s
  const TOUCH = 0.8;          // flowers may touch and overlap a little before they bump
  const BOUNCE = 0.8;         // restitution of flower hits...
  const SOFTEN = 2.5;         // ...then divided by this: soft, absorbing contacts
  const ROD_GAP = 0.55;       // cursor reach beyond the flower's edge
  const ROD_SPRING = 30;      // gentle push out of the rod (a still cursor only nudges)
  const ROD_CALM = 4;         // extra damping for touched flowers: no bouncing on a still cursor
  const ROD_SHOVE = 4.5;      // shove from a moving cursor, × its speed
  const ROD_DRAG = 5.5;       // how much of the cursor's movement is passed on
  const CURSOR_MAX = 18;      // units/s: faster cursor moves count as this
  const MAX_SPEED = 10;       // units/s for cursor pushes
  const ROLL = 1.8;           // tumble: spin follows sideways movement
  const MAX_SPIN = 10;        // rad/s
  const FLOAT = reduceMotion ? 0 : 0.28; // gentle drift around the resting spot
  const Z_AXIS = new THREE.Vector3(0, 0, 1);

  const cursor = {
    ray: new THREE.Ray(),
    world: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    active: false,
    t: 0,
    cx: 0,
    cy: 0,
  };
  const n3 = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const tq = new THREE.Quaternion();
  let spring = SPRING;
  let speedCap = MAX_SPEED; // raised for a moment by a blast
  let simT = 0;

  function homeOf(b, out) {
    const depth = (camZ - b.hz) / camZ; // further back = wider view
    out.set(
      b.hx * halfW * depth + FLOAT * Math.sin(simT * 0.45 + b.ph),
      b.hy * halfH * depth + FLOAT * Math.sin(simT * 0.37 + b.ph * 1.3),
      b.hz + FLOAT * 0.8 * Math.sin(simT * 0.3 + b.ph * 0.7),
    );
    return out;
  }

  function step(dt) {
    simT += dt;
    const damp = Math.pow(DAMP_BASE, dt);

    // 1. Spring back to each flower's own (gently floating) spot; damping.
    for (const b of bodies) {
      homeOf(b, b.home);
      tmp.subVectors(b.home, b.p);
      b.v.addScaledVector(tmp, spring * dt);
      b.v.multiplyScalar(damp);
    }

    // 2. Soft flower-to-flower collisions (heavier flowers move less).
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        n3.subVectors(b.p, a.p);
        const touch = (a.r + b.r) * TOUCH;
        const d2 = n3.lengthSq();
        if (d2 >= touch * touch || d2 < 1e-10) continue;
        const dist = Math.sqrt(d2);
        n3.divideScalar(dist);
        const overlap = touch - dist;
        const wa = b.m / (a.m + b.m);
        a.p.addScaledVector(n3, -overlap * wa);
        b.p.addScaledVector(n3, overlap * (1 - wa));
        const vn = tmp.subVectors(b.v, a.v).dot(n3);
        if (vn < 0) {
          const imp = (-(1 + BOUNCE) * vn) / (1 / a.m + 1 / b.m) / SOFTEN;
          a.v.addScaledVector(n3, -imp / a.m);
          b.v.addScaledVector(n3, imp / b.m);
        }
      }
    }

    // 3. The cursor rod.
    if (cursor.active && !entering) {
      const o = cursor.ray.origin;
      const d = cursor.ray.direction;
      const speed = Math.min(cursor.vel.length(), CURSOR_MAX);
      for (const b of bodies) {
        tmp.subVectors(b.p, o);
        const along = tmp.dot(d);
        tmp.addScaledVector(d, -along); // from the rod to the flower
        const dist = tmp.length();
        const reach = b.r + ROD_GAP;
        if (dist >= reach) continue;
        if (dist < 1e-5) tmp.set(Math.random() - 0.5, Math.random() - 0.5, 0);
        tmp.normalize();
        const overlap = reach - dist;
        // Still cursor: slide gently out of the way and calm down.
        b.v.addScaledVector(tmp, overlap * ROD_SPRING * dt);
        b.v.multiplyScalar(Math.max(0, 1 - ROD_CALM * dt));
        // Moving cursor: shove aside and carry along, harder for faster moves.
        if (speed > 0.05) {
          b.v.addScaledVector(tmp, speed * ROD_SHOVE * dt);
          tmp2.copy(cursor.vel).clampLength(0, CURSOR_MAX);
          b.v.addScaledVector(tmp2, ROD_DRAG * dt);
          markInteracted();
        }
      }
    }

    // 4. Move and tumble: spin follows sideways movement, then settles back to
    //    a slow idle turn.
    speedCap = Math.max(MAX_SPEED, speedCap - 10 * dt);
    const ease = 1 - Math.exp(-4 * dt);
    for (const b of bodies) {
      if (b.v.lengthSq() > speedCap * speedCap) b.v.setLength(speedCap);
      b.p.addScaledVector(b.v, dt);
      tmp.crossVectors(Z_AXIS, b.v).multiplyScalar(ROLL / b.r).add(b.idleW);
      b.w.lerp(tmp, ease);
      const wl = b.w.length();
      if (wl > 1e-5) {
        tq.setFromAxisAngle(tmp.copy(b.w).divideScalar(wl), Math.min(wl, MAX_SPIN) * dt);
        b.q.premultiply(tq);
      }
    }
  }

  // Click / tap: blast away the flowers near that point.
  function blastAt(point, strength = 1) {
    speedCap = 18;
    for (const b of bodies) {
      tmp.subVectors(b.p, point);
      tmp.z *= 0.5;
      const dist = tmp.length();
      const f = strength * 18 * Math.exp(-dist / 4.5);
      if (f < 0.2) continue;
      if (dist < 1e-4) tmp.set(Math.random() - 0.5, Math.random() - 0.5, 0.3);
      b.v.addScaledVector(tmp.normalize(), f);
      b.v.z += (Math.random() - 0.2) * f * 0.4;
    }
  }

  // Enter: everything flies outwards.
  function blastAll(strength = 1) {
    speedCap = 40;
    for (const b of bodies) {
      tmp.copy(b.p);
      tmp.z = 0;
      if (tmp.lengthSq() < 1e-4) tmp.set(Math.random() - 0.5, Math.random() - 0.5, 0);
      b.v.addScaledVector(tmp.normalize(), strength * 12);
      b.v.z += strength * (2 + Math.random() * 6);
    }
  }

  const m4 = new THREE.Matrix4();
  const sv = new THREE.Vector3();
  function writeInstances() {
    for (const b of bodies) {
      m4.compose(b.p, b.q, sv.setScalar(b.s));
      for (const m of kinds[b.kind].meshes) m.setMatrixAt(b.idx, m4);
    }
    for (const k of kinds) for (const m of k.meshes) m.instanceMatrix.needsUpdate = true;
  }

  const dummy = new THREE.Object3D();
  function stepDrift(dt, t) {
    for (let i = 0; i < DRIFT; i++) {
      const p = D[i];
      const depth = (camZ - p.z) / camZ;
      p.y -= (p.fall * dt * (entering ? 2.5 : 1)) / (halfH * depth);
      p.x += ((Math.sin(t * 0.6 + p.sway) * 0.25 + 0.12) * dt) / (halfW * depth);
      p.rx += p.spin * dt;
      p.ry += p.spin * 0.6 * dt;
      if (p.y < -1.15) { p.y = 1.15; p.x = (Math.random() - 0.5) * 2; }
      if (p.x > 1.1) p.x = -1.1;
      dummy.position.set(p.x * halfW * depth, p.y * halfH * depth, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      drift.setMatrixAt(i, dummy.matrix);
    }
    drift.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- Pointer ---------------- */

  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  let interacted = false;
  let downAt = 0;

  function markInteracted() {
    if (interacted) return;
    interacted = true;
    hint.classList.add('is-gone');
  }

  function updateCursor(clientX, clientY) {
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    cursor.ray.copy(raycaster.ray);
    if (!raycaster.ray.intersectPlane(zPlane, hit)) return;
    const now = performance.now();
    if (cursor.active && now - cursor.t < 100) {
      const dt = Math.max((now - cursor.t) / 1000, 0.004);
      tmp.subVectors(hit, cursor.world).divideScalar(dt).clampLength(0, 40);
      cursor.vel.lerp(tmp, 0.5);
    } else {
      cursor.vel.set(0, 0, 0);
    }
    cursor.world.copy(hit);
    cursor.t = now;
    cursor.cx = clientX;
    cursor.cy = clientY;
    cursor.active = true;
  }

  window.addEventListener('pointermove', (e) => {
    // Mouse: always. Touch/pen: only while pressed.
    if (e.pointerType === 'mouse' || e.buttons) updateCursor(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (entering || !e.isPrimary) return;
    if (e.pointerType !== 'mouse') cursor.active = false; // no fling from where the last finger lifted
    updateCursor(e.clientX, e.clientY);
    downAt = performance.now();
  });

  window.addEventListener('pointerup', (e) => {
    // A quick click or tap (not a drag) blasts the flowers near it.
    if (downAt && performance.now() - downAt < 250 && !entering) {
      blastAt(cursor.world, reduceMotion ? 0.3 : 1);
      markInteracted();
    }
    downAt = 0;
    if (e.pointerType !== 'mouse') cursor.active = false;
  });
  window.addEventListener('pointercancel', () => { cursor.active = false; downAt = 0; });
  window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) cursor.active = false; });
  window.addEventListener('blur', () => { cursor.active = false; });

  /* ---------------- Camera, Enter ---------------- */

  const backOut = (x) => { const c = 1.4; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
  const startT = performance.now();
  let enterStart = 0;

  function placeCamera(now) {
    let z = camZ;
    if (!reduceMotion) {
      // Intro: ease in from further away.
      const k = THREE.MathUtils.clamp((now - startT - 300) / 1700, 0, 1);
      z = THREE.MathUtils.lerp(camZ * 1.35, camZ, backOut(k));
    }
    if (entering) {
      const k = Math.min((now - enterStart) / 1500, 1);
      const e = k * k * (3 - 2 * k);
      z *= 1 - 0.45 * e;
      if (k > 0.5) veil.classList.add('is-on');
      if (k === 1 && !stopped) {
        stopped = true;
        renderer.setAnimationLoop(null);
        goToInvitation();
      }
    }
    camera.position.set(0, 0, z);
    camera.lookAt(0, 0, 0);
  }

  function scatterStart() {
    // Start outside the screen and further back; the springs bring each
    // flower in to its own spot.
    for (const b of bodies) {
      homeOf(b, b.home);
      b.p.copy(b.home).multiplyScalar(1.8);
      b.p.z = b.home.z - 4 - Math.random() * 6;
      b.v.set(0, 0, 0);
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
    spring = 0;
    blastAll(1);
    enterStart = performance.now();
  }

  function reset() {
    entering = false;
    stopped = false;
    spring = SPRING;
    speedCap = MAX_SPEED;
    veil.classList.remove('is-on');
    opening.classList.remove('is-leaving');
    scatterStart();
    if (reduceMotion) {
      for (let i = 0; i < 600; i++) step(1 / 60);
      renderStill();
    } else {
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
    camera.updateProjectionMatrix();
    // Pull the camera back far enough that the flowers fill the screen with
    // some room between them (about 3.9 units² of screen per flower).
    camZ = THREE.MathUtils.clamp(Math.sqrt(((bodies.length - MIDDLE) * 3.9) / (4 * camera.aspect)) / TAN, 20, 42);
    halfH = TAN * camZ;
    halfW = halfH * camera.aspect;
    if (reduceMotion) renderStill();
  }
  window.addEventListener('resize', resize);
  resize();
  scatterStart();

  const clock = new THREE.Clock();
  let simTime = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 1 / 30);
    const now = performance.now();
    simTime += dt;
    if (cursor.active) {
      // Refresh the rod from the last screen position (the camera may have moved).
      ndc.set((cursor.cx / window.innerWidth) * 2 - 1, -(cursor.cy / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      cursor.ray.copy(raycaster.ray);
      if (now - cursor.t > 50) cursor.vel.multiplyScalar(0.5); // a resting cursor stops shoving quickly
    }
    // Two half steps keep contacts smooth at any frame rate.
    step(dt / 2);
    step(dt / 2);
    writeInstances();
    stepDrift(dt, simTime);
    placeCamera(now);
    renderer.render(scene, camera);
  }

  function renderStill() {
    placeCamera(performance.now());
    writeInstances();
    renderer.render(scene, camera);
  }

  if (reduceMotion) {
    // Let the flowers settle without showing movement, then show one still picture.
    for (let i = 0; i < 600; i++) step(1 / 60);
    renderStill();
  } else {
    renderer.setAnimationLoop(frame);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) renderer.setAnimationLoop(null);
      else if (!stopped) {
        clock.getDelta();
        renderer.setAnimationLoop(frame);
      }
    });
  }

  if (new URLSearchParams(location.search).has('debug')) {
    // simulate(seconds, moveFn): run the physics at 60 steps/s without waiting for
    // real frames; moveFn(t) may return {x, y} screen coords for the cursor.
    const simulate = (seconds, moveFn) => {
      const dt = 1 / 60;
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        const at = moveFn && moveFn(i * dt);
        if (at) {
          const prev = cursor.world.clone();
          ndc.set((at.x / window.innerWidth) * 2 - 1, -(at.y / window.innerHeight) * 2 + 1);
          raycaster.setFromCamera(ndc, camera);
          cursor.ray.copy(raycaster.ray);
          raycaster.ray.intersectPlane(zPlane, hit);
          cursor.vel.copy(cursor.active ? hit.clone().sub(prev).divideScalar(dt) : new THREE.Vector3()).clampLength(0, 40);
          cursor.world.copy(hit);
          cursor.active = true;
        } else {
          cursor.active = false;
        }
        step(dt / 2);
        step(dt / 2);
      }
      writeInstances();
      renderer.render(scene, camera);
    };
    window.__garden = { bodies, cursor, camera, renderer, blastAt, simulate };
  }

  requestAnimationFrame(() => canvas.classList.add('is-ready'));
  return { enter, reset };
}

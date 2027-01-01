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
    'quince':      { w: 610, h: 650, dir: 60,  blooms: [[0.0033, 0.2754, 0.3672, 0.2723], [0.3426, 0.6754, 0.3066, 0.2723]],
                     // the sunbirds of design/paintings/4 (lifted off with design/cut_sunbirds.py)
                     // fly in once their branch has grown and land on it. from: the side
                     // they come from (-1 left, 1 right), the way they face; lift: the
                     // turn that raises the wing and the tail; pivots as fractions of the box
                     visitor: { kind: 'bird', src: 'sunbird-left', box: [0.241, 0.4431, 0.3393, 0.4169],
                                from: -1, lift: 1, feet: [0.531, 0.657], shoulder: [0.662, 0.229], tail: [0.329, 0.605],
                                bloom: 1 } },   // the tip of its perch is painted with this flower
    'quince-top':  { w: 509, h: 562, dir: 250, blooms: [[0.7446, 0.3541, 0.2554, 0.2527]],
                     visitor: { kind: 'bird', src: 'sunbird-right', box: [0.2515, 0.2189, 0.5049, 0.7456],
                                from: 1, lift: -1, feet: [0.444, 0.279], shoulder: [0.389, 0.136], tail: [0.669, 0.298] } },
    'sweetpea':    { w: 840, h: 430, dir: 75,  blooms: [[0.3048, 0.393, 0.2024, 0.3767], [0.5619, 0.1209, 0.2369, 0.3814]] },
    'honeysuckle': { w: 694, h: 380, dir: 270, blooms: [[0.2939, 0.0105, 0.5504, 0.6763]] },
    'passion':     { w: 740, h: 640, dir: 115, blooms: [[0.0662, 0.2125, 0.3635, 0.4125]],
                     // the dragonfly from design/paintings/7 (cut with design/cut_dragonfly.py)
                     // lands on the top stamens once the flower has opened
                     visitor: { src: 'dragonfly', box: [0.269, -0.011, 0.28, 0.3815], bloom: 0 } },
    'iris':        { w: 470, h: 312, dir: 40,  blooms: [[0.0043, 0.0513, 0.6723, 0.9167]] },
    'pompom':      { w: 384, h: 355, dir: 300, blooms: [[0.2318, 0.1944, 0.5521, 0.4845]] },
    'tulip':       { w: 490, h: 449, dir: 30,  blooms: [[0.2837, 0, 0.698, 0.6281]] },
    'sweetpea2':   { w: 430, h: 340, dir: 70,  blooms: [[0.3302, 0.3265, 0.3628, 0.5059]] },
    'quince-low':  { w: 570, h: 600, dir: 35,  blooms: [[0.1123, 0.3817, 0.3281, 0.3367], [0.5333, 0.59, 0.3105, 0.245]] },
  };

  // One flower per section. side = screen edge it hangs from; flip mirrors the
  // painting so a branch painted on the left can come from the right.
  // width: [desktop, phone] in vw (desktop is capped by max px); top: CSS value
  // (phoneTop overrides it on phones); bottom instead of top stands the spray on
  // the bottom of its section (the footer's branch grows up from the page's
  // end). On phones the sprays of ordinary sections sit in a band at the top of
  // the section and the text starts below the flower, so it never runs over the
  // painting (band: false turns that off). unless: a selector; the flower is
  // left out on pages that have it (so a flower isn't shown twice); only: the
  // flower is used only on pages that have it. play: instead of following the
  // scroll, the spray grows by itself, in dur seconds after a pause of delay
  // seconds, once its section has come up to `at` of the screen height (and
  // has started its entrance, if it has one: the hero's text fades in when
  // site.js gives it .is-in) and the spray is on screen. The hero uses it: on
  // the invitation it is the first screen (hidden by the cover until that
  // opens), and on the save the date it is a short second screen, so a
  // scroll-driven grow would finish before it is seen or stop half-way.
  // The hero and the footer keep their own layout.
  const PLAN = [
    { sel: '.hero',     spray: 'quince',      side: 'left',  flip: false, width: [32, 36], max: 560, top: '46%', phoneTop: '80%', play: { at: 0.45, delay: 0.9, dur: 2.8 } },
    { sel: '.hero',     spray: 'quince-top',  side: 'right', flip: false, width: [26, 44], max: 460, top: '64px', play: { at: 0.45, delay: 0.25, dur: 2.8 } },
    { sel: '#welcome',  spray: 'sweetpea',    side: 'left',  flip: false, width: [38, 64], max: 680, top: '6%' },
    { sel: '#schedule', spray: 'honeysuckle', side: 'right', flip: false, width: [38, 46], max: 640, top: '3%', phoneTop: '-3%' },
    { sel: '#location', spray: 'passion',     side: 'right', flip: true,  width: [34, 50], max: 580, top: '22%', phoneTop: '0%' },
    { sel: '#details',  spray: 'iris',        side: 'right', flip: true,  width: [30, 34], max: 500, top: '6%', phoneTop: '-2%' },
    { sel: '#faq',      spray: 'pompom',      side: 'left',  flip: true,  width: [25, 34], max: 400, top: '8%', phoneTop: '-2%' },
    { sel: '#rsvp',     spray: 'tulip',       side: 'right', flip: true,  width: [32, 38], max: 480, top: '30%', phoneTop: '4%' },
    { sel: '#contact',  spray: 'sweetpea2',   side: 'left',  flip: false, width: [30, 34], max: 500, top: '6%', phoneTop: '-6%' },
    // a second flower for the contact section where the page has no tulip of
    // its own (the save the date); on phones it sits low on the right, under
    // the buttons, so it keeps out of the sweet pea's band
    { sel: '#contact',  spray: 'tulip',       side: 'right', flip: true,  width: [24, 30], max: 380, top: '34%', phoneTop: '85%', band: false, unless: '#rsvp' },
    // the footer quince: on the save the date it grows from the left, so it
    // doesn't sit on the same side as the contact section's tulip just above
    { sel: '.footer',   spray: 'quince-low',  side: 'right', flip: true,  width: [30, 50], max: 480, bottom: '0px', band: false, only: '#rsvp' },
    { sel: '.footer',   spray: 'quince-low',  side: 'left',  flip: false, width: [30, 50], max: 480, bottom: '0px', band: false, unless: '#rsvp' },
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
    if (plan.unless && document.querySelector(plan.unless)) return;   // that page has it elsewhere
    if (plan.only && !document.querySelector(plan.only)) return;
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

    let visitor = null;
    if (s.visitor && s.visitor.kind === 'bird') {
      // tail, body and folded wing: layers of the same size that stack exactly
      // (design/cut_sunbirds.py), so the wing can beat and the tail flick
      const v = s.visitor, [x, y, w, h] = v.box;
      const img = document.createElement('div');
      img.className = 'wc__visitor wc__visitor--bird';
      const pct = (p) => `${(p[0] * 100).toFixed(1)}% ${(p[1] * 100).toFixed(1)}%`;
      const part = (name, origin) => {
        const p = new Image();
        p.className = 'wc__visitor-part wc__visitor-' + name;
        p.alt = '';
        p.decoding = 'async';
        if (plan.sel !== '.hero') p.loading = 'lazy';
        p.src = IMG + v.src + '-' + name + '.webp';
        if (origin) p.style.transformOrigin = pct(origin);
        img.appendChild(p);
        return p;
      };
      const tail = part('tail', v.tail), body = part('body'), wing = part('wing', v.shoulder);
      img.style.left = x * 100 + '%';
      img.style.top = y * 100 + '%';
      img.style.width = w * 100 + '%';
      img.style.height = h * 100 + '%';
      img.style.transformOrigin = pct(v.feet);       // it dips and turns about its feet
      el.appendChild(img);
      visitor = { kind: 'bird', img, tail, body, wing, from: v.from, lift: v.lift, bloom: v.bloom != null ? blooms[v.bloom] : null,
                  ar: (w * s.w) / (h * s.h), started: false, landed: false };
    } else if (s.visitor) {
      const v = s.visitor, [x, y, w, h] = v.box, bl = s.blooms[v.bloom];
      // body and wings are separate layers of the same size (design/split_dragonfly.py),
      // so the wings can flick about their roots once it has landed
      const img = document.createElement('div');
      img.className = 'wc__visitor';
      const part = (name) => {
        const p = new Image();
        p.className = 'wc__visitor-part wc__visitor-' + name;
        p.alt = '';
        p.decoding = 'async';
        p.loading = 'lazy';
        p.src = IMG + v.src + '-' + name + '.webp';
        img.appendChild(p);
        return p;
      };
      part('body');
      const hind = part('wing-hind'), fore = part('wing-fore');
      img.style.left = x * 100 + '%';
      img.style.top = y * 100 + '%';
      img.style.width = w * 100 + '%';
      img.style.height = h * 100 + '%';
      // turn about the flower's own centre, so it sways together with the flower
      const ox = (bl[0] + bl[2] * 0.5 - x) / w, oy = (bl[1] + bl[3] * 0.62 - y) / h;
      img.style.transformOrigin = `${(ox * 100).toFixed(1)}% ${(oy * 100).toFixed(1)}%`;
      el.appendChild(img);
      visitor = { img, fore, hind, bloom: blooms[v.bloom], landed: false };
    }

    host.appendChild(el);
    const band = plan.band !== false && host.classList.contains('section');
    items.push({ plan, s, el, host, band, stem, blooms, visitor, grow: 0, target: 0, done: false,
                 play: plan.play || null, entrance: !!host.querySelector('.hero-in'), clock: 0 });
  }

  function size() {
    H = window.innerHeight;
    phone = window.innerWidth < 700;
    for (const it of items) {
      const w = Math.min(it.plan.width[phone ? 1 : 0] * window.innerWidth / 100, phone ? 9999 : it.plan.max);
      it.el.style.width = Math.round(w) + 'px';
      it.el.style.top = it.plan.bottom ? 'auto' : (phone && it.plan.phoneTop) || it.plan.top;
      if (it.plan.bottom) it.el.style.bottom = it.plan.bottom;
      if (it.band) {
        it.host.style.paddingTop = '';
        if (phone) {
          // the flower's body takes the top ~75% of the spray; text starts below it
          it.el.style.top = '0px';
          const base = parseFloat(getComputedStyle(it.host).paddingTop) || 0;
          const need = Math.round(w * it.s.h / it.s.w * 0.75 + 12);
          if (need > base) it.host.style.paddingTop = need + 'px';
        }
      }
    }
  }

  // Paint one spray at growth g (0..1) and time t (seconds, for the sway).
  function paint(it, g, t) {
    // The branch is painted in along its growing direction: a short soft edge,
    // so the half-grown part never looks washed out.
    const p = -6 + g * 118;
    const m = `linear-gradient(${it.s.dir}deg, #000 ${p - 9}%, transparent ${p}%)`;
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
      // a bud is a touch deeper in colour, then softens as it opens (no blur:
      // a blurred bud looked as if the picture had not loaded)
      const sat = 1.25 - 0.25 * open;
      b.img.style.filter = sat > 1.005 ? `saturate(${sat.toFixed(3)})` : '';
      b.open = open;
      b.swayNow = sway;
    }

    // A visitor (the dragonfly) flies in from above, away from the flower, as
    // the flower finishes opening, and settles on it.
    const v = it.visitor;
    if (v && v.kind === 'bird') {
      // a bird waits until its branch has (all but) grown and the flower by its
      // perch has opened, then flies in
      if (!v.started && g >= 0.86 && (!v.bloom || v.bloom.open >= 0.97)) { v.started = true; arrive(it); }
    } else if (v) {
      const k = smooth(clamp01((v.bloom.open - 0.7) / 0.3));
      const off = 1 - k;
      v.img.style.opacity = smooth(clamp01(k * 1.8)).toFixed(3);
      v.img.style.transform = `rotate(${(v.bloom.swayNow - off * 16).toFixed(2)}deg) translate(${(off * 55).toFixed(1)}%, ${(-off * 70).toFixed(1)}%)`;
      if (k >= 1 && !v.landed) { v.landed = true; v.img.classList.add('is-landed'); if (!reduce) restAndFlick(it); }
    }
  }

  // A resting dragonfly keeps its wings still and spread, and now and then
  // gives them a quick little quiver: 2-4 tiny beats in about half a second,
  // the hindwings a moment behind the forewings. Then still again for 3-4 s.
  function flick(v) {
    if (!v.fore.animate) return;
    const beats = 2 + Math.floor(Math.random() * 3);
    const amp = 0.7 + Math.random() * 0.5;
    const wing = (el, deg, squash, lag) => {
      const kf = [{ transform: 'none', offset: 0 }];
      for (let i = 0; i < beats; i++) {
        const f = amp * (1 - i / (beats + 0.5));           // each beat a little smaller
        const o = (i + 0.5) / (beats + 0.6);
        kf.push({ transform: `rotate(${(-deg * f).toFixed(2)}deg) scale(1, ${(1 - squash * f).toFixed(3)})`, offset: o * 0.9 });
        kf.push({ transform: `rotate(${(deg * 0.3 * f).toFixed(2)}deg) scale(1, 1)`, offset: ((i + 1) / (beats + 0.6)) * 0.9 + 0.02 });
      }
      kf.push({ transform: 'none', offset: 1 });
      el.animate(kf, { duration: 110 * beats + 120, delay: lag, easing: 'ease-in-out' });
    };
    wing(v.fore, 7, 0.1, 0);
    wing(v.hind, 5, 0.08, 45);
  }
  function restAndFlick(it) {
    const v = it.visitor;
    clearTimeout(v.timer);
    v.timer = setTimeout(() => {
      const r = it.el.getBoundingClientRect();
      if (!document.hidden && r.bottom > 0 && r.top < H) flick(v);
      restAndFlick(it);
    }, 3000 + Math.random() * 1000);
  }

  // A sunbird arrives the way a small bird really lands: a few quick wing
  // beats as it comes in from beyond its own side, a little above the branch, a glide on half-raised
  // wings down a soft arc, then, just before the branch, it flares (body tips
  // up, tail fans down, two or three strong braking beats), hangs a moment
  // just above the perch and lets itself down onto it; then it settles (a
  // soft dip on its legs, the wing folds, the tail bobs for balance).
  // With reduced motion it is simply there on its perch.
  function arrive(it) {
    const v = it.visitor;
    const parts = [v.tail, v.body, v.wing];
    if (reduce || !v.img.animate) { perch(it); return; }
    Promise.all(parts.map((p) => (p.decode ? p.decode().catch(() => {}) : null))).then(() => fly(it));
  }
  function perch(it) {
    const v = it.visitor;
    v.img.style.opacity = 1;
    v.landed = true;
    v.img.classList.add('is-landed');
  }
  function fly(it) {
    const v = it.visitor, f = v.from, L = v.lift, ar = v.ar;
    const dur = 2600, n = 104;
    // timeline (ms): quick beats, glide, flare with braking beats, let down
    const BEAT_END = 700, GLIDE_END = 1500, FLARE_END = 2250;
    // path: a cubic arc in % of the bird's width (translate's y % is of its
    // height, hence ar), from high beyond its side down to the perch
    const P = [[f * 200, -120 * ar], [f * 125, -100 * ar], [f * 30, -28 * ar], [0, 0]];
    const bez = (t, i) => {
      const u = 1 - t;
      return u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i];
    };
    const bump = (x, c, w) => Math.exp(-((x - c) / w) * ((x - c) / w));
    const body = [], wing = [], tail = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, ms = u * dur;
      // eases off steadily: quick at first, very slow over the last stretch
      const t = 1 - Math.pow(1 - u, 2.4);
      let px = bez(t, 0), py = bez(t, 1);
      // the flare: it rises a little just above the branch, then sinks onto it
      py -= 9 * ar * bump(u, 0.83, 0.08) * (1 - smooth(clamp01((u - 0.9) / 0.1)));
      // nose a little down while gliding, up in the flare, level on landing
      const pitch = -f * (5 * (1 - smooth(clamp01(u / 0.55)))) +
                    f * 9 * bump(u, 0.8, 0.1) * (1 - smooth(clamp01((u - 0.9) / 0.1)));
      const sc = 0.74 + 0.26 * smooth(clamp01(u / 0.78));
      body.push({ offset: u, opacity: smooth(clamp01(ms / 380)),
                  transform: `translate(${px.toFixed(2)}%, ${py.toFixed(2)}%) rotate(${pitch.toFixed(2)}deg) scale(${sc.toFixed(3)})` });
      // wing: quick small beats, then held half raised for the glide, then
      // big slower braking beats in the flare, then folding down
      let wa, wsy = 1;
      if (ms < BEAT_END) {
        const ph = (ms / 125) % 1, up = 0.5 - 0.5 * Math.cos(ph * 2 * Math.PI);
        wa = -4 + 34 * up; wsy = 1 - 0.14 * (1 - up);
      } else if (ms < GLIDE_END) {
        const k = smooth(clamp01((ms - BEAT_END) / 160));
        wa = 30 * (1 - k) + 20 * k + 2 * Math.sin(ms / 140);
      } else if (ms < FLARE_END) {
        const ph = ((ms - GLIDE_END) / 240) % 1, up = 0.5 + 0.5 * Math.cos(ph * 2 * Math.PI);
        wa = 2 + 38 * up; wsy = 1 - 0.1 * (1 - up);
      } else {
        wa = 40 * (1 - smooth(clamp01((ms - FLARE_END) / (dur - FLARE_END)))) * 0.35;
      }
      wing.push({ offset: u, transform: `rotate(${(L * wa).toFixed(2)}deg) scale(1, ${wsy.toFixed(3)})` });
      // tail: lifted a touch in flight, fanned down to brake in the flare
      const ta = -6 * (1 - smooth(clamp01((ms - GLIDE_END) / 300))) + 10 * bump(u, 0.82, 0.09);
      tail.push({ offset: u, transform: `rotate(${(L * ta).toFixed(2)}deg)` });
    }
    v.img.style.opacity = 1;
    const flight = v.img.animate(body, { duration: dur, easing: 'linear' });
    v.wing.animate(wing, { duration: dur, easing: 'linear' });
    v.tail.animate(tail, { duration: dur, easing: 'linear' });
    flight.onfinish = () => {
      perch(it);
      const last = wing[wing.length - 1].transform;
      // settling: a soft dip on its legs, the wing folds home, the tail bobs
      v.img.animate([
        { transform: 'none' },
        { transform: `translateY(${(2.2 * ar).toFixed(2)}%) rotate(${(-f * 1.6).toFixed(1)}deg)`, offset: 0.35 },
        { transform: `translateY(${(-0.4 * ar).toFixed(2)}%)`, offset: 0.7 },
        { transform: 'none' },
      ], { duration: 820, easing: 'cubic-bezier(.3,.6,.35,1)' });
      v.wing.animate([
        { transform: last },
        { transform: `rotate(${-L * 1.5}deg)`, offset: 0.6 },
        { transform: 'none' },
      ], { duration: 600, easing: 'ease-out' });
      v.tail.animate([
        { transform: 'none' },
        { transform: `rotate(${L * 7}deg)`, offset: 0.3 },
        { transform: `rotate(${-L * 2}deg)`, offset: 0.62 },
        { transform: `rotate(${L * 1}deg)`, offset: 0.85 },
        { transform: 'none' },
      ], { duration: 1000, easing: 'ease-in-out' });
      live(it);
    };
  }
  // Once it sits, every 6-12 s a small sign of life, never two at once: a
  // flick of the tail, a bob on its legs, or the wing lifted a little and
  // folded again.
  function live(it) {
    const v = it.visitor;
    clearTimeout(v.timer);
    v.timer = setTimeout(() => {
      const r = it.el.getBoundingClientRect();
      if (!document.hidden && r.bottom > 0 && r.top < H) lifeSign(v);
      live(it);
    }, 6000 + Math.random() * 6000);
  }
  function lifeSign(v, which) {
    const L = v.lift, f = v.from;
    const k = which || ['tail', 'tail', 'bob', 'wing'][Math.floor(Math.random() * 4)];
    if (k === 'tail') {
      v.tail.animate([
        { transform: 'none' },
        { transform: `rotate(${L * 7}deg)`, offset: 0.25 },
        { transform: `rotate(${-L * 1.5}deg)`, offset: 0.55 },
        { transform: `rotate(${L * 3}deg)`, offset: 0.75 },
        { transform: 'none' },
      ], { duration: 700, easing: 'ease-in-out' });
    } else if (k === 'bob') {
      v.img.animate([
        { transform: 'none' },
        { transform: `translateY(${(2 * v.ar).toFixed(2)}%) rotate(${(-f * 1.5).toFixed(1)}deg)`, offset: 0.35 },
        { transform: 'none', offset: 0.7 },
        { transform: 'none' },
      ], { duration: 900, easing: 'ease-in-out' });
    } else {
      v.wing.animate([
        { transform: 'none' },
        { transform: `rotate(${L * 7}deg)`, offset: 0.35 },
        { transform: `rotate(${-L * 1}deg)`, offset: 0.7 },
        { transform: 'none' },
      ], { duration: 650, easing: 'ease-in-out' });
    }
  }

  function measure() {
    const atEnd = window.scrollY + H >= document.documentElement.scrollHeight - 4;
    for (const it of items) {
      const r = it.el.getBoundingClientRect();
      if (it.play) {
        // grows by itself once its section is in view (see PLAN); target 1 arms it
        if (it.target < 1) {
          const hr = it.host.getBoundingClientRect();
          const inView = hr.top <= H * it.play.at && hr.bottom > H * 0.2 &&
                         r.top + r.height * 0.4 < H && r.bottom > 0;
          if (inView && (!it.entrance || it.host.classList.contains('is-in'))) it.target = 1;
        }
        continue;
      }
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
      if (it.play && it.grow < it.target) {
        // a timed grow: slow start, steady middle, the buds opening unhurried at the end
        // (its own clock, from the capped frame steps, so a hidden tab doesn't jump it)
        it.clock += dt;
        it.grow = Math.max(it.grow, smooth(clamp01((it.clock - it.play.delay) / it.play.dur)));
        moving = true;
      } else if (it.grow < it.target) {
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
    // a timed spray may be waiting for its section's entrance (.is-in), which
    // can start without a scroll (the invitation's cover opening)
    if (window.MutationObserver) {
      const mo = new MutationObserver(kick);
      for (const it of items) if (it.play && it.entrance) mo.observe(it.host, { attributes: true, attributeFilter: ['class'] });
    }
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); kick(); }, 150); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

    if (/[?&]debug/.test(location.search)) {
      window.__wc = {
        list: () => items.map((it) => ({ spray: it.plan.spray, sel: it.plan.sel, grow: +it.grow.toFixed(3), top: Math.round(it.el.getBoundingClientRect().top + window.scrollY) })),
        growAll: () => { for (const it of items) it.target = 1; kick(); },
        setAll: (g) => { for (const it of items) { it.grow = it.target = g; paint(it, g, 0); } },
        flick: () => { for (const it of items) if (it.visitor && it.visitor.landed && it.visitor.kind !== 'bird') flick(it.visitor); },
        // the birds fly in again, or give a sign of life now ('tail', 'bob', 'wing')
        fly: () => { for (const it of items) if (it.visitor && it.visitor.kind === 'bird' && it.visitor.started) { clearTimeout(it.visitor.timer); it.visitor.img.getAnimations({ subtree: true }).forEach((a) => a.cancel()); fly(it); } },
        life: (k) => { for (const it of items) if (it.visitor && it.visitor.kind === 'bird' && it.visitor.landed) lifeSign(it.visitor, k); },
      };
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

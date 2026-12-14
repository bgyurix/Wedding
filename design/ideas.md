# Watercolor redesign: ideas (research only, nothing implemented)

Source art: 6 webp paintings in `design/paintings/` (170–430 KB each, on paper backgrounds). Ranked by **impact ÷ effort**, best first.

## A. Tasteful touches

| # | Touch | Cheap way to build it | Impact | Effort |
|---|-------|----------------------|--------|--------|
| 1 | **Paper grain over everything** | One tiled 256px noise PNG/webp (or inline SVG `feTurbulence` as a data-URI) on `body::after`, `mix-blend-mode: multiply`, opacity ~0.06, `pointer-events:none`. Makes flat cream feel like cotton paper and hides banding. | High | Very low |
| 2 | **Soft-edged painting reveal on scroll** (the "bloom") | CSS `mask-image` radial/linear gradient whose size animates via a custom property driven by one `IntersectionObserver` or CSS `animation-timeline: view()` (progressive enhancement). See section B. | Very high | Low–med |
| 3 | **Birds that breathe, not loop** | Cutout birds as `<img>`; idle: 6–8 s `ease-in-out` `translateY(±3px) rotate(±0.6deg)`; on hover/tap a tiny lean toward each other (`transform-origin` at the feet). Pause with `animation-play-state` when off-screen. | High | Low |
| 4 | **Ink-bleed headline reveal** | Names/section titles fade in with `filter: blur(8px)→0` + `letter-spacing` settling, `opacity 0→1`, ~1.2 s. For true "ink spreading", animate an SVG `feTurbulence` displacement `scale` 30→0 on the heading (one filter, 1 element). | Med–high | Low |
| 5 | **Brushstroke section dividers** | One or two painted strokes (crop from the paintings: a stem or leaf) as `background-image` between sections; draw on with a left-to-right `mask` wipe. Or an SVG path with `stroke-dashoffset` for a thin golden vine. | Med | Low |
| 6 | **Falling petals, restrained** | 8–12 absolutely positioned petal crops (from quince/sweet pea), CSS-only drift keyframes with randomized delays via inline `--d`; stop at `prefers-reduced-motion`. Much cheaper than the WebGL garden; consider reusing it only on the opening. | Med | Low |
| 7 | **Monogram "B & Á" as a watercolor wash** | Type the letters in the display font with `background-clip:text` filled by a blurred crop of a painting (pink/coral from the quince). Add a faint paint-edge via `filter:url(#rough)` (feTurbulence + feDisplacementMap scale 2–3). | Med | Low |
| 8 | **Wet-paper hover on buttons/RSVP** | Button background is a radial-gradient "blot" that grows from the pointer position (`--x/--y` set in a tiny pointermove handler) with the same grain. | Low–med | Low |

## B. Convincing "watercolor growing" from raster cutouts

Raster paintings can't truly grow, so fake it with how paint behaves: it **spreads from a point, edges are wet and irregular, and color arrives slightly before detail**.

1. **Feathered mask wipe along the branch (best value).** Put the painting in a container with `mask-image: linear-gradient(to right, #000 var(--p), transparent calc(var(--p) + 18%))`; animate `--p` (register with `@property`) 0%→100%. The 18% soft band reads as a wet edge. For a branch entering from a side, use the matching direction or a `radial-gradient` anchored at the stem's base so growth spreads from where the branch is rooted. Rotate the gradient angle to follow a diagonal branch.
2. **Mask along a path (more organic).** Stack 3–5 hand-placed radial gradients in one `mask-image` list ("blobs" along the stem), each growing in sequence via staggered `--p1…--p5`. Costs nothing extra to decode and avoids the "scanner bar" look of a linear wipe.
3. **Bud → bloom without separate art.** Layer the same flower twice: (a) a heavily blurred, desaturated, scaled-down copy (`filter: blur(10px) saturate(.6)`, `scale(.7)`) and (b) the sharp copy. On scroll progress crossfade and scale 0.7→1, blur→0, `saturate` .6→1. It reads as paint opening up. If the user's sister is willing, a second "bud" painting per flower would be far better, but it is optional.
4. **Rough, wet edges: SVG displacement.** One shared `<filter id="rough">`: `feTurbulence baseFrequency≈0.03 numOctaves=3` → `feDisplacementMap scale=6-12`. Apply to the *mask container*, not to the image, so the paint stays crisp while only the reveal boundary looks bleeding. Animate `scale` or `seed` on a timer (not per frame) for a subtle "drying" flicker. Chrome/Safari handle it; keep it off low-end phones (see C).
5. **Canvas option (only if CSS is not enough).** One `<canvas>` per hero: preload the image, then draw it with `globalCompositeOperation='destination-in'` onto a growing set of soft radial brush stamps following a polyline. Most flexible, but it needs a JS animation loop and pixel work; use only for the bird/branch hero.
6. **Scroll binding.** Use CSS `animation-timeline: view()` where supported (Chromium, Safari 26); fall back to an `IntersectionObserver` that plays a one-shot CSS transition (no continuous scroll handler). One-shot reveals are sturdier than scrubbing and look just as good.
7. **Multiply blend.** Paper-white backgrounds in the paintings disappear with `mix-blend-mode: multiply` on a cream page, which gives instant "painted on the page" cutouts without alpha-edge halos. Check that the page background is the same tone as the painting's paper (or slightly lighter).

## C. Phone performance notes

- Paintings are already webp. Make 2 widths per image (e.g. 800 and 1600 px) and serve via `srcset`/`sizes`; most phones need ≤800 px wide for a side branch at half-width. Aim for ≤120 KB each on mobile; q≈70–75 is usually fine for watercolor (soft gradients compress well, but watch banding in washes: grain overlay hides it).
- If a branch needs real alpha (no multiply trick), export lossy webp *with alpha* (supported everywhere now) instead of PNG.
- `loading="lazy"` + `decoding="async"` on everything below the fold; give explicit `width`/`height` to avoid layout shift.
- Only animate `transform`, `opacity`, and `mask-position`/`@property` values on small elements. Large `filter: blur()` and big SVG displacement filters are the expensive ones: use them on small areas (headings, one flower) and disable the filter variants under `(pointer: coarse)` or `prefers-reduced-motion`.
- Animations that are off-screen should be paused (IntersectionObserver toggling a class); a handful of always-running infinite animations adds up on old phones.
- Don't stack the 3D opening garden, grain overlay with blend modes, and big masked images all at once; `mix-blend-mode` on a full-viewport overlay forces compositing of everything beneath it. Prefer a plain low-opacity grain (no blend mode) if scroll feels heavy.
- Budget: total page images under ~1 MB on mobile first load, hero painting preloaded (`<link rel="preload" as="image" imagesrcset=...>`), the rest lazy.

## Suggested order
1. Paper grain (#1) and multiply-blended cutouts (B7): minutes, biggest look change.
2. Feathered mask wipe (B1/B2) + bud→bloom crossfade (B3) for the section reveals: the core of the "growing" idea.
3. Idle bird motion (#3), ink-bleed headings (#4), brush dividers (#5).
4. Petals (#6), monogram (#7), button blot (#8) only if time allows; SVG displacement edges (B4) as a desktop-only polish.

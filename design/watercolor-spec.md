# Watercolor redesign: design spec

Source: the 6 paintings in `design/paintings/`. The colour values below were read off the paintings by eye and cross-checked
with a pixel sampler, then adjusted so text passes contrast. Treat them as starting values; tune on screen.

## What the paintings give us
- **Paper:** warm cream with a visible grain, about `#fcf5eb`. It is lighter and a touch pinker than the site's current `--paper` (`#f5efe4`).
- **Line:** there is no black outline anywhere. Forms are soft wet edges, with thin olive-gold tendrils that curl at the ends.
- **Composition:** each painting is an L-shaped or C-shaped frame, with a large empty area kept clear for text. That is the right model for our
  sections: the branch hugs one edge and the text sits in the open paper.
- **Bird colours:** the quetzals are teal-green with a red breast, on a brown twig. Teal is the only cool accent besides violet.

## Palette (tokens to add or change)
| Token | Hex | Use |
|---|---|---|
| `--paper` | `#fcf5eb` | page background (change from `#f5efe4`) |
| `--paper-deep` | `#f4ece0` | tinted sections (replace the flat tint with a soft wash, see Sections) |
| `--card` | `#fffaf3` | cards, form panels |
| `--ink` | `#1f2a1e` | body text (keep, 13.8:1 on paper) |
| `--ink-2` | `#4a5446` | secondary text (keep, 7.3:1) |
| `--ink-3` | `#6b7265` | tertiary text. Darken from `#7b8275`, which is only 3.7:1 and fails for small text. |
| `--accent` | `#8a5a2c` | brown links and buttons (keep, 5.4:1), the colour of the painted twigs |
| `--coral` | `#e8765f` | quince petals. **Decorative only**, never for text. |
| `--coral-deep` | `#b8483a` | coral for text: 4.8:1 on paper, use for labels and small accents |
| `--rose` | `#e9748a` | sweet pea / honeysuckle pink, decorative |
| `--rose-deep` | `#a63d52` | rose for text: 5.7:1 |
| `--plum` | `#7a4f8f` | iris / passion flower violet, decorative. Text version `#6a4c8a`: 6.4:1 |
| `--lilac` | `#b9a2d1` | soft iris petal, backgrounds and washes |
| `--leaf` | `#7d9764` | main leaf green (mid-tone); `--leaf-deep` `#5d7a48`, `--leaf-olive` `#a8a35a` for light leaves |
| `--teal` | `#3f8a8a` | quetzal teal, use sparingly (focus rings, one accent line) |
| `--gold` | `#d9a63e` | stamens and tendrils; for text on paper use `#8c6a1f` (4.6:1) |
| `--amber` | `#f2b25c` | parrot tulip yellow-orange, decorative |
| `--branch` | `#8a6a55` | twig brown (use for thin lines and dividers) |

Rules:
- Coral, rose, plum, teal and gold work on paper only as decoration. Text colours must come from `--ink`, `--ink-2`, `--accent` and the `-deep` variants above.
- Replace `--line` with `rgba(138, 106, 85, 0.22)` (twig brown) so rules look painted, not grey-green.
- Keep `--danger` and `--success`, but soften toward the palette: danger `#a63d52`, success `#5d7a48`.
- Dress-code swatches in the details section should reuse these hexes so the page and the dress code agree.

## Typography
Keep Cormorant Garamond for display and Jost for body. Cormorant's high-contrast, calligraphic strokes match the thin tendrils,
and Jost stays quiet beside colourful art. Two small suggestions:
- Use Cormorant **italic** for the "&" and section kickers; its swashes echo the tendril curls.
- Set display sizes at weight 400–500 over art (300 gets thin on busy painted backgrounds). Body text stays at 17px, weight 400.
- Chinese stays on Noto Serif SC / Noto Sans SC (already in tokens).

## Sections: flower, entry side, readability
Mapping you proposed is sound, because each pair differs in colour from its neighbours (quince coral, then pink, then
honeysuckle peach, then violet, then blue-violet, then red, then orange, then violet again). Two notes:
- **Contact = sweet pea purple** is the second sweet pea, which is fine because welcome uses pink and contact uses purple/magenta. Keep them clearly different.
- **Footer = quince** closes the page like the hero, which is a nice bookend. Show it as a closing bloom (fully open, no animation).

| Section | Flower | Branch enters from | Text zone / notes |
|---|---|---|---|
| hero | coral quince (+ buds on a twig); the two quetzals sit slightly to the side | **left**, rising from the bottom-left (painting 1 / 3 pose); birds stay left-of-centre | Names and date stay centred or right of centre. Keep the bird tail clear of the date. Quince blooms last (buds open on load, ~1.2 s). |
| welcome | sweet pea (pink, with tendrils) | **right**, from the top right | Short text. Let the tendrils reach into the margin but never cross the paragraph. |
| schedule | honeysuckle (long peach/pink trumpets, gold stamens) | **left**, along the left edge, vine climbing down with the timeline | The timeline already has a vertical line on the left: align the vine to that line so it feels like one thing, and put the time labels on the right of it. |
| location | passion flower (white and violet) | **right**, from the bottom right | Text and map buttons left, flower right and below the buttons. Passion flower is the busiest bloom: keep it away from the address block. |
| details | iris (violet) | **left**, low, rising from the bottom-left | Two panels (dress code and gifts). Iris sits in the gutter or the corner outside the first panel, not behind either one. |
| faq | red pom-pom flower | **right**, top right | Accordion rows run full width, so keep the bloom in the top-right corner of the section head, small (about 140px), and let one leaf run along the section's right edge. |
| rsvp | parrot tulip (magenta, orange, yellow) | **left**, bottom-left, with its long stem | The form is the busiest block on the page. The tulip is large and colourful, so put it beside the heading only, or fade the branch out (opacity 0.35) behind fields. Never behind inputs. |
| contact | sweet pea, purple/magenta | **right**, trailing vine along the right edge | Small block: more art room here. |
| footer | quince in full bloom | **both sides** (twig from the left, bud twig from the right) framing the monogram and names | Closing bookend. Static after it appears. |

### Behaviour
- Branch grows in with a clip or mask along its length (about 900 ms, `--ease-out`), then the bloom opens bud to flower (about 1.4 s) as the section reaches
  60% of the viewport. Run it once per section; do not replay on scroll back.
- **Bud to flower in a painted style:** crossfade 3 states (bud, half, full) with a small scale-up (0.82 to 1) and a slight rotation (about 6 degrees).
  This works in a flat painted look, where 3D is not needed.
- Tendrils should draw themselves last (SVG stroke-dashoffset or a mask).
- Mobile: scale the art to about 55% of the desktop size and anchor it to the corner. Cap it at 28% of section width so the text keeps the rest.
- `prefers-reduced-motion`: show the finished state with no growth.
- Art layers must have `pointer-events: none` and `aria-hidden="true"`.

### Backgrounds
- Replace `section--tint`'s flat colour with a wash: `radial-gradient(120% 80% at 20% 0%, rgba(233,116,138,0.07), transparent 60%), var(--paper-deep)`.
  A faint pink or lilac wash per section (rose, lilac, leaf, amber tints at 6–8% opacity) keeps one-colour-per-flower without hurting text contrast.
- Keep the paper grain texture, as the paintings have visible grain. Reduce its opacity if the PNG/WebP art has its own.

## Asset notes (for whoever cuts out the art)
- Cut each flower and branch with a transparent background (WebP or PNG). The paper in the paintings is `#fcf5eb`, so it is easy to remove with a soft threshold. Save at 2x for the hero only; section art at 1x is enough (about 600px wide).
- Painting 2 (wide) gives the cleanest L-shaped quince, passion flower and honeysuckle vine for the hero and schedule.
  Painting 4 gives the best honeysuckle and a second, smaller sunbird. Painting 5 gives sweet pea, iris and parrot tulip on their own, with a lot of clean paper.
  Painting 6 has everything but crowded, so use it only for the cover or an OG image.
- The red pom-pom flower appears only in painting 6 (right side, about 800 to 940 px across, 740 to 880 px down); that crop will need a clean cut.

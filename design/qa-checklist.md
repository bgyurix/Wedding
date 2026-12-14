# QA checklist: watercolor redesign

Scope: `prototype/index.html` (scroll-grown branches, a different flower per section, restyled `site.css`), `prototype/opening.html` (two painted birds) and the opening → invitation handoff.
Tester: Agent 3 (read-only; no site edits, no commits). Report to the manager session.

## 0. Setup
- Serve with the static server on http://localhost:5500. URLs: `/prototype/opening.html`, `/prototype/index.html`, plus `?debug` where the scripts support it (`window.__branches`, `window.__garden`).
- Viewports: desktop 1280×800 and 1024×768; phone 375×812 (mobile preset, touch emulation); also 768×1024 once.
- Start each pass with `localStorage.clear()` / `sessionStorage.clear()` so the cover and language start fresh. Record the browser and DPR.
- Pass/fail is recorded as ✅ / ❌ with a measured value or screenshot name. Anything ❌ gets: URL, viewport, steps, expected, actual.

## 1. Per-section scroll walk (repeat at desktop and 375×812)
Sections in order: Hero (`#top`), Welcome, Program (`#schedule`), Location, Details (dress code and gifts), FAQ, RSVP, footer.
For every section, scroll in steps of about 0.5 viewport height with 1 s waits, then check:
- [ ] The branch for that section is drawn on from a screen edge (left or right); the tip moves smoothly, with no jumps or stutter.
- [ ] A bud opens into a flower, and the flower type differs from the neighbouring sections (note each: hero __, welcome __, schedule __, location __, details __, faq __, rsvp __).
- [ ] Scrolling back up un-draws the branch and closes the flower (or keeps a sane state); scroll down again re-draws it. No stuck half-state, no flicker.
- [ ] Fast scroll (jump with the End key, then Home): the final state is correct after about 1 s; no stuck or missing branches.
- [ ] Nothing painted covers text, headings, the countdown, buttons (calendar, maps, copy, gifts toggle, submit), the FAQ "+" icons or any form field. Measure with `elementFromPoint` at the centre of each of those elements: the top element must be the element itself (or its child), never the canvas. Also compare the branch bounding box with the bounding rect of `h1–h3, p, button, a, input, textarea, label, summary`; overlap > 0 px is ❌ for interactive elements and ≥ 20 px for text.
- [ ] Contrast: body text is still readable over any watercolor wash (check the darkest and lightest areas; text ≥ 4.5:1 against the actual background).
- [ ] `pointer-events: none` on all decorative layers; click-through works (click a button under a branch).
- [ ] The branch never overflows to create a horizontal scrollbar: `document.documentElement.scrollWidth === innerWidth` at every scroll position.
- [ ] Sticky topbar stays on top; its links (including the language switch) stay clickable over branches.

## 2. Interactions inside sections
- [ ] FAQ: each item opens and closes; the "+" turns into a close icon; height animates without a layout jump; a branch/flower doesn't cover the icon; keyboard (Tab, Enter/Space) works.
- [ ] RSVP form: choose yes/no, the guest count stepper, guest name fields, dietary and message fields, validation messages, submit button. Nothing is hidden under paint. Tab through every control and check the focus ring is visible.
- [ ] Gifts toggle expands the bank details; copy buttons give feedback.
- [ ] Calendar button, map links and copy address still work.
- [ ] Countdown ticks and shows "today" state correctly (can fake with a date override if offered).

## 3. Language switching (HU / EN / 中文)
- [ ] Switch HU → EN → 中文 → HU at least 5 times while scrolled to: hero, schedule, FAQ, RSVP (open form) and the cover.
- [ ] After each switch: no text left in the old language (spot check headings, buttons, the FAQ, placeholders, aria-labels, page `<title>` and `<html lang>`), no layout jump larger than 40 px at the current scroll position, no overlapping text, and branches/flowers keep their state (no restart or flash).
- [ ] 中文 line lengths do not overflow buttons or the topbar at 375 px. Long Hungarian words do not overflow at 375 px.
- [ ] The language choice persists across reload and carries from opening → invitation.
- [ ] Switching while the FAQ is open and while the RSVP has typed values keeps the values.

## 4. Resize and orientation
- [ ] Resize 1280 → 1024 → 768 → 375 → 1280 while scrolled mid-page: branches re-lay out within about 300 ms, still anchored to the screen edges, nothing covers text, no leftover painted artifacts, canvas size matches the viewport (check `canvas.width / devicePixelRatio`).
- [ ] Rotate on phone (375×812 → 812×375): layout holds, text readable, branches don't cover the form.
- [ ] Zoom 200% (browser zoom): content still reachable; branches do not block.
- [ ] A very tall page: the document height does not change by more than a few px after branches initialise (no layout shift; check CLS with the Performance observer).

## 5. Reduced motion
- [ ] Emulate `prefers-reduced-motion: reduce` (DevTools or colour-scheme emulation) and reload.
- [ ] Branches are present fully grown (or absent), with no drawing animation, no flower-opening animation, no sparkles, no petals.
- [ ] Reveal-on-scroll still shows all content (nothing stays hidden at opacity 0).
- [ ] Birds on the opening page do not flap or fly; the opening scene is calm; the Enter button still works.

## 6. Console, network and weight
- [ ] Console clean on load and while scrolling the whole page, switching languages and submitting the form: zero errors and zero warnings (record any).
- [ ] No 404s or failed requests (check the network list), including fonts, images, `locales/*`, the paintings.
- [ ] Image load weight: record total transferred bytes and the biggest assets for opening.html and index.html (cold cache). Targets: each painted image ≤ 250 KB, total page transfer ≤ 1.5 MB excluding fonts (flag anything bigger); modern formats (webp); `loading="lazy"` or decode async for below-the-fold images; explicit `width/height` to avoid shifts.
- [ ] Fonts: no flash of invisible text longer than about 1 s; fallback is sensible.
- [ ] Performance: scroll the full page and measure frame times (rAF deltas): median ≤ 17 ms, 95th percentile ≤ 25 ms at desktop; ≤ 33 ms at 375×812. CPU idle when not scrolling (the branch loop stops).
- [ ] Memory: no growth after 5 scroll-up/down cycles (canvas not re-created; listeners not duplicated).
- [ ] `document.hidden` (background tab): animation loops pause.

## 7. Opening page (`opening.html`), including the two painted birds
- [ ] Both birds are visible, do not cover the names, the date, the Enter button or the language switch at desktop and 375×812; they sit in sensible positions, and the painting edges blend (no hard rectangular edge or visible background mismatch).
- [ ] Birds' motion (idle sway, flap or hop) is smooth; tapping/hovering one reacts if designed; nothing breaks on a fling or wheel.
- [ ] Existing behaviour is not broken: drag/fling momentum, tilt, lean, petals avoiding the cursor, idle spin after 2 s, wheel and arrow keys, HU/EN/中文 text and `<html lang>`.
- [ ] Image weight for the birds (see section 6) and no layout shift when they load.
- [ ] No console errors; WebGL context lost/restored handled.

## 8. Opening → invitation handoff
- [ ] Enter → fly-in transition runs (about 1.8 s), then `/prototype/index.html` loads with the cover hidden (or visible if that is the new design: record which) and the chosen language is kept.
- [ ] Back → opening page is clean (camera reset, button enabled, hint visible, birds present, no stuck veil).
- [ ] Reload `index.html` directly: the cover/dialog behaves the same as before the redesign.
- [ ] Rapid double click on Enter, and Enter then immediate Back: no broken state.

## 9. Cover dialog (`#cover`, role=dialog)
- [ ] With the cover open: it is centred and fully visible at 375×812 and 1024×768; the watercolor styling is readable; the language buttons and the "open invitation" button work; the page behind is not scrollable; branches and sparkles are hidden or behind it.
- [ ] Focus is trapped in the dialog; Escape/Enter behaviour is sensible; screen reader label (`aria-labelledby="cover-title"`).
- [ ] After opening: focus moves to the main content, scrolling works, the hero reveal animation plays, and the first branch starts at the right moment (not before the cover is gone).
- [ ] Language switch on the cover updates the cover texts and the page behind it.

## 10. Visual / style review (watercolor restyle in `site.css`)
- [ ] Consistent palette and type; no unstyled leftovers (old flat cards, default buttons, black borders); `section--tint` sections look intentional.
- [ ] No hard-edged rectangles from paintings, no visible seams between sections, no banding in washes.
- [ ] Hover, focus and active states exist for buttons and links; focus rings visible on watercolor backgrounds.
- [ ] Tap targets ≥ 44×44 px at 375 px (check buttons, FAQ rows, language switch, steppers).
- [ ] Print or "view source" sanity: no inline errors; HTML validates (no duplicate ids).

## 11. Accessibility quick pass
- [ ] Decorative canvases/images are `aria-hidden` or have empty alt; meaningful images have alt text in the active language.
- [ ] Keyboard-only walk-through from the topbar to the submit button; the order follows the visual order.
- [ ] Headings in a logical hierarchy (one h1).
- [ ] Zoom/contrast already covered in sections 1 and 4; with `forced-colors` the page is still usable.

## 12. Report format (to the manager)
1. Five-line summary (ready to ship? top 3 blockers).
2. Pass/fail table by section with measured values.
3. Bugs list: severity (blocker / major / minor), repro steps, viewport, screenshot path, suspected cause with file and line if visible.
4. Performance numbers (transfer bytes, frame times, console messages).
5. Suggested fixes, with concrete numbers.

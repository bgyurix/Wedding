# Wedding website

Private invitation site with RSVP, in Hungarian, English and Chinese.
The full plan is in [PLAN.md](PLAN.md).

## Status

- **Front end: prototype done.** Guest invitation page and admin dashboard, working with fake data.
- **Backend: not started.** Files in `app/` are placeholders that describe what goes in them.

## Look at the prototype

**PyCharm:** open the `Wedding` folder, pick **Prototype** in the run menu at the top right, and press the green ▶. (Or open `run.py` and press ▶ next to it.) The save-the-date page opens in your browser (the painted cherry tree first; scroll down for the rest), and the console lists the links to the other pages. Stop with the red ■.

**Terminal:**

```bash
python3 run.py
```

Pages (port 8000, or the next free one, as printed in the console):

- Invitation: http://localhost:8000/prototype/index.html
- Save the date (opens on the painted cherry tree, then scrolls on; no schedule, dress code, gifts, FAQ or RSVP): http://localhost:8000/prototype/savethedate.html
- Admin: http://localhost:8000/prototype/admin.html
- Opening page (painted cherry tree with the two quetzals): http://localhost:8000/prototype/opening.html

### The opening page

`prototype/opening.html` is a separate, swappable welcome page. It shows a watercolor cherry tree with the two quetzals beside the names (`static/img/wc/tree-wide.webp` on wide screens, `tree-tall.webp` on phones; made by `design/compose_tree.py`, then `design/tree_feet.py` for the birds' feet and a lighter file). **Enter** opens `index.html`, skipping that page's own cover.

The earlier 3D version is still in the code, switched off with `SHOW_BLOSSOMS = false` in `static/js/opening.js`: 3D cherry blossoms (open flowers, half-open flowers and buds) float across the whole screen and react to the cursor like the shapes on lusion.co. Moving the mouse shoves and tumbles the flowers it touches, a click blasts the nearby ones away, and they all float back to their spots. **Enter** blasts them away and opens `index.html`, skipping that page's own cover.

- To use it as the first page, send guests the opening page link instead of `index.html`. To go back, just link `index.html` again; nothing else needs changing.
- Files: `static/js/opening.js` (names, languages, Enter; always works), `static/js/blossoms.js` (the 3D scene, three.js from a CDN), `static/css/opening.css`.
- Feel settings are in the "Physics" block of `blossoms.js` (`SPRING`, `ROD_SHOVE`, `ROD_DRAG`, `MAX_SPEED`, `ROLL`). Flower counts are in `KINDS`.
- The earlier floating tree island is kept as a backup: add `?scene=garden` to the address (`static/js/garden.js`).
- If 3D can't run (old phone, blocked network), guests get the names and the Enter button on a plain background. Add `?debug` to the address to inspect the state in the console.

`run.py` turns off browser caching, so a normal refresh always shows your latest changes. Needs Python 3.8+, nothing to install.

It must run through a local server (not by double-clicking the file), because the page loads its translations from `locales/`.

On the guest page, the **Demo** button (bottom left) switches between states: normal invite, invite full, deadline passed, and showing the cover again. Any 8-character edit code (e.g. `TQ7M-4KXA`) opens a sample reply.

All names, dates, addresses, phone numbers and the bank account are **placeholders**.

## Folders

```
app/            Python backend (FastAPI) — placeholders for now
  schema.sql    SQLite tables (step 1)
templates/      Jinja2 templates — will be ported from prototype/
static/
  css/          tokens.css (design tokens), site.css (guest), admin.css
  js/           site.js (guest page), admin.js (dashboard)
  img/          favicon; og-image.png comes from Figma
locales/        hu.json, en.json, zh.json — every text on the guest page
prototype/      index.html, admin.html, mock.js (fake data + fake API)
scripts/        seed data, nightly backup — placeholders
tests/
```

## How the front end connects to the backend later

`prototype/mock.js` has a `MockApi` object with the same calls the real server will provide:

| Front end calls             | Real endpoint (phase 2)   |
|-----------------------------|---------------------------|
| `MockApi.createRsvp()`      | `POST /api/rsvp`          |
| `MockApi.updateRsvp()`      | `PUT /api/rsvp`           |
| `MockApi.findByEditCode()`  | `POST /api/rsvp/lookup`   |

Swapping these for `fetch()` calls is the only change `site.js` needs. The seat limit is checked in the mock too, but the server must check it again inside a transaction. The browser can never be trusted with that.

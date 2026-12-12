# Wedding website

Private invitation site with RSVP, in Hungarian, English and Chinese.
The full plan is in [PLAN.md](PLAN.md).

## Status

- **Front end: prototype done.** Guest invitation page and admin dashboard, working with fake data.
- **Backend: not started.** Files in `app/` are placeholders that describe what goes in them.

## Look at the prototype

**PyCharm:** open the `Wedding` folder, pick **Prototype** in the run menu at the top right, and press the green ▶. (Or open `run.py` and press ▶ next to it.) The invitation opens in your browser. Stop with the red ■.

**Terminal:**

```bash
python3 run.py
```

Pages (port 8000, or the next free one, as printed in the console):

- Invitation: http://localhost:8000/prototype/index.html
- Admin: http://localhost:8000/prototype/admin.html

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

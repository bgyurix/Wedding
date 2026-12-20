# Wedding website: notes for Claude

Invitation site with RSVP for Barbara & Ádám (15 May 2027), in Hungarian
(default), English and Chinese (Simplified). Two people work on it, each with
their own Claude, so keep changes small and pull before starting.

## Working together

- Always `git pull` before you start, and commit small, focused changes with
  clear messages. Push only when the person you work with says so.
- Don't rewrite or reformat files you aren't changing: the other person may be
  editing them at the same time.
- Never force-push and never rewrite history on `main`.
- For bigger changes, work on a branch and open a pull request, so the other
  person can look before it lands on `main`.

## Privacy rules (the repository is public)

- Never commit real guest data: `*.db` (the SQLite file `wedding.db`), backups,
  `.env`, exports of RSVPs. `.gitignore` covers these; don't weaken it.
- Never commit real phone numbers, bank details, home addresses or e-mail
  addresses. The prototype uses placeholder data; real details are shared
  privately.
- Never commit screen recordings, screenshots or other large media from the
  project root (`*.mov`, `*.mp4` are ignored).
- Don't copy third-party art, fonts or code that isn't free to use. The
  watercolor images come from the family's own paintings in `design/paintings/`.

## How to run it

```bash
python3 run.py
```

It serves the folder on port 8000 (or the next free one) with caching off:

- Invitation: http://localhost:8000/prototype/index.html (add `?debug` to
  inspect the flowers: `window.__wc.list()`)
- Save the date: http://localhost:8000/prototype/savethedate.html, a shorter
  copy of the invitation (names, date, venue, contacts). Its first screen is
  the opening page's painted cherry tree (`static/css/savethedate.css`); no
  cover or Enter button, guests just scroll. When you change a
  shared part of `index.html` (hero, venue, contact, footer), change it here too.
- Admin: http://localhost:8000/prototype/admin.html
- Opening page (painted cherry tree): http://localhost:8000/prototype/opening.html

It must be served (not opened as a file), because translations load from
`locales/`. No build step and nothing to install for the prototype.

## Layout

- `prototype/` plain HTML pages (the current front end, working with fake data).
- `static/css/` `tokens.css` (colours, fonts), `site.css` (invitation),
  `watercolor.css` (painted flowers), `opening.css`, `admin.css`.
- `static/js/` `site.js` (page logic, i18n, RSVP form), `watercolor.js`
  (branches that grow and bloom while scrolling), `petals.js` (falling petals),
  `opening.js` (opening page; its 3D blossoms in `blossoms.js` are switched
  off with `SHOW_BLOSSOMS`),
  `admin.js`.
- `static/img/wc/` flower cut-outs: `<name>.webp` (branch and leaves) plus
  `<name>-bloom<N>.webp` (petals, animated from bud to bloom).
  `design/cut.py` makes them from `design/paintings/`, then
  `design/split_blooms.py` keeps the leaves on the branch so there are no seams.
- `locales/{hu,en,zh}.json` all visible text. Add every new key to all three
  files; Hungarian is the source.
- `app/` FastAPI backend (not built yet; files describe what goes in them),
  `templates/` Jinja2, `scripts/` seed and backup, `PLAN.md` the full plan.

## Style

- Plain HTML, CSS and JavaScript, no frameworks on the front end.
- Mobile first: most guests open it on a phone from WhatsApp, Messenger or
  WeChat. Check 375 px wide as well as desktop, with no sideways scrolling.
- Respect `prefers-reduced-motion`: animations must have a still fallback.
- Keep it light: images as WebP, lazy-loaded below the first screen.

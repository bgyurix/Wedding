# Wedding Website: Structure & Plan

## Decisions so far

| Topic | Decision |
|-------|----------|
| Invites | Private links with a seat limit. **Open links first**, named links later. |
| Languages | **Hungarian (default)**, English, Chinese (Mandarin, Simplified characters) |
| Backend | **Python + FastAPI** |
| Pages | Jinja2 templates + Tailwind CSS, designed in Figma |
| Database | **SQLite** (one file on the server) |
| Hosting | One small rented server (VPS, ~€4–5/month) + a domain (~€10–15/year) |
| Deployment | Laptop → GitHub → server |

---

## 1. How invites work

**Every invite is a private link with a seat limit**, e.g. `yoursite.com/i/k7Qx9p`. There's no open public sign-up, and you don't need to know guests' names in advance.

### Step 1: open links (build this first)
- One link per group, e.g. "Péter's colleagues", "University friends", or one per family.
- The page shows a general greeting ("Szeretettel meghívunk!"), or an optional group greeting.
- Guests **type their own names** when they RSVP.
- Each link has a **seat limit** (`max_guests`). When the seats are full, the link stops accepting RSVPs, so a forwarded link can't bring in extra people.
- After submitting, guests get a short **edit code**, so they can change their answer until the deadline.

### Step 2: named links (add later)
- For close family and friends: greeting by name ("Kedves Anna és Péter!"), with names already filled in.
- Built on top of step 1. No rewrite needed.

### Sending
- Open links: post once in a group chat.
- Named links: a **"Send on WhatsApp"** button in the admin page opens WhatsApp with the message and link already filled in.
- Printed invitations: a QR code for each link.

---

## 2. Questions to ask your sister

- [ ] Names, date, and the exact invitation wording (in Hungarian, then translated)
- [ ] Who will check the **English and Chinese** texts? (Ideally a native speaker, not just a translation tool.)
- [ ] Rough number of guests and groups
- [ ] Which events: civil ceremony, church, dinner, party?
- [ ] Times, venues, addresses
- [ ] RSVP deadline
- [ ] Kids invited?
- [ ] Meal choice? Allergies?
- [ ] Extra questions: song request, staying overnight, needs transport?
- [ ] Dress code
- [ ] Gifts: registry, bank details, or "no gifts"?
- [ ] Accommodation, parking, shuttle
- [ ] Photos of the couple / "our story"?
- [ ] Printed invitations too?
- [ ] Domain name idea, e.g. `annaespeter.hu`

---

## 3. Pages: what guests see

Mobile-first: most guests will open it from WhatsApp, Messenger or WeChat on a phone.

| # | Section | Contents | Priority |
|---|---------|----------|----------|
| 1 | **Hero** | Couple's names, date, place, countdown, greeting | Must |
| 2 | **Schedule** | Timeline of the day | Must |
| 3 | **Location** | Venue, map, parking, "Open in Google Maps" button | Must |
| 4 | **RSVP** | Yes/no, number of people, names, allergies, message. Editable until the deadline. | Must |
| 5 | **Contact** | Who to ask (phone / WhatsApp) | Must |
| 6 | **Dress code** | Short text, optionally a colour palette | Should |
| 7 | **FAQ** | Kids? Parking? Phones? Gifts? | Should |
| 8 | **Gifts** | Shown only with a valid invite link | Should |
| 9 | **Accommodation & travel** | Hotels, shuttle | Could |
| 10 | **Our story** | Photos and a short timeline | Could |
| 11 | **After the wedding** | Photo gallery, thank-you message | Later |

**Language switch:** `HU | EN | 中文` in the corner. Hungarian is the default. The choice is remembered in a cookie.

**Details that make it look professional:**
- **Link preview** (Open Graph image + title): what people see first in WhatsApp. Design it in Figma, in Hungarian.
- "Add to calendar" button (.ics file)
- A clear RSVP confirmation screen
- Subtle animation only. A good typeface pairing matters more than effects.
- Favicon with the couple's initials

---

## 4. Admin page: what your sister uses

Password-protected `/admin`, so she can manage things without you:

- **Links:** create a link, set the label, greeting and seat limit, copy it, download its QR code. Shows seats used ("5 / 8").
- **RSVPs:** list of everyone who answered, with totals (coming / not coming).
- **Allergy list:** ready to send to the caterer.
- **Export to CSV:** for seating plans.
- **Send on WhatsApp** button (step 2, for named links).

---

## 5. Data model (SQLite)

Step 1 needs only two tables:

```sql
CREATE TABLE invite (
  id          INTEGER PRIMARY KEY,
  token       TEXT    NOT NULL UNIQUE,   -- random, the private link
  label       TEXT    NOT NULL,          -- internal: "Péter's colleagues"
  greeting    TEXT,                      -- optional, shown to guests
  max_guests  INTEGER NOT NULL,          -- seat limit
  created_at  TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE rsvp (
  id            INTEGER PRIMARY KEY,
  invite_id     INTEGER NOT NULL REFERENCES invite(id),
  attending     INTEGER NOT NULL,        -- 1 = yes, 0 = no
  guest_count   INTEGER NOT NULL,        -- counts against max_guests
  names         TEXT    NOT NULL,        -- "Kovács Péter, Kovács Anna"
  dietary_notes TEXT,
  message       TEXT,
  language      TEXT    NOT NULL,        -- 'hu' | 'en' | 'zh'
  edit_code     TEXT    NOT NULL,        -- lets the guest change their answer
  created_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

**Step 2 (named / personal links)** adds one column and one table. Nothing above is removed:

```sql
ALTER TABLE invite ADD COLUMN kind TEXT NOT NULL DEFAULT 'open';  -- 'open' | 'named'

CREATE TABLE guest (                     -- names you fill in before sending a named link
  id         INTEGER PRIMARY KEY,
  invite_id  INTEGER NOT NULL REFERENCES invite(id),
  name       TEXT    NOT NULL,           -- "Kovács Anna"
  attending  INTEGER                     -- NULL = no answer yet, 1 = yes, 0 = no
);
```

- **Open link:** the guest types their names, and they're stored in `rsvp.names` (as in step 1).
- **Named link:** the names are already in `guest`. The page greets them by name, and the guest only ticks yes or no for each person.
- Old open links keep working unchanged, because `kind` defaults to `'open'`.

**SQLite setup:**
- Turn on WAL mode: `PRAGMA journal_mode=WAL;`
- Turn on foreign keys: `PRAGMA foreign_keys=ON;`
- Check the seat limit **inside a transaction**, so two people can't both take the last seat.
- Never commit `wedding.db` to git (add it to `.gitignore`).

---

## 6. How it all fits together

```
Guest's phone  →  submits RSVP
      ↓
Server (VPS)   →  Python code receives it
      ↓
wedding.db     →  saved in SQLite, on the server
```

```
Laptop  →  write and test code (with a test database of fake guests)
GitHub  →  git push
Server  →  git pull + restart → new version is live
```

- **The code travels, the database stays.** The real `wedding.db` lives only on the server.
- You check RSVPs through the admin page, or download a copy of `wedding.db` / a CSV.
- Nightly automatic backup of `wedding.db` on the server.

---

## 7. Languages (i18n)

- All text lives in translation files: `locales/hu.json`, `en.json`, `zh.json`. No text is hard-coded in the templates.
- Hungarian is the source language. Write it first, then translate.
- Dates and times per language: `2027. június 12., 15:00` · `12 June 2027, 3:00 pm` · `2027年6月12日 15:00`
- Set `<html lang="hu">` / `"en"` / `"zh-Hans"` to match the chosen language.
- **Fonts:** check that the chosen fonts have Hungarian **ő ű** (many decorative fonts don't). Chinese needs its own font, e.g. Noto Serif SC or Noto Sans SC. Load it only on Chinese pages, because Chinese fonts are large.
- Have a native speaker check the Chinese text. Machine translation of wedding wording often sounds odd.

---

## 8. Security & privacy

- Tokens and edit codes must be **random** (`secrets.token_urlsafe`), never `1, 2, 3…`.
- **Rate-limit** RSVP submissions and token lookups.
- `noindex` + robots.txt so the site doesn't appear in Google.
- Show sensitive info (exact address, bank details) only with a valid invite link.
- Admin page behind a real login (hashed password), not a hidden URL.
- Validate every input on the server.
- **GDPR:** you're storing names and allergy info (health data). Add a short privacy note, collect only what's needed, and delete the data a few months after the wedding.
- On the server: HTTPS (Caddy does it automatically), SSH key login only, firewall, automatic security updates.

---

## 9. Tech stack

| Layer | Choice |
|-------|--------|
| Language | Python 3.12+ |
| Web framework | FastAPI |
| Templates | Jinja2 |
| Styling | Tailwind CSS |
| Database | SQLite (built-in `sqlite3`, or SQLAlchemy) |
| Translations | JSON files + a small helper (or Babel) |
| Server | VPS, e.g. Hetzner, Ubuntu |
| Web server / HTTPS | Caddy in front of Uvicorn |
| Code hosting | GitHub (private repo) |

---

## 10. Project structure

```
wedding/
├── app/
│   ├── main.py              # FastAPI app, routes
│   ├── db.py                # SQLite connection, queries
│   ├── schema.sql           # CREATE TABLE statements
│   ├── i18n.py              # loads translations, picks language
│   ├── security.py          # tokens, edit codes, admin login
│   └── routes/
│       ├── invite.py        # /i/{token}
│       ├── rsvp.py          # RSVP submit + edit
│       └── admin.py         # /admin
├── templates/
│   ├── base.html
│   ├── invite.html
│   ├── rsvp_done.html
│   └── admin/
├── static/                  # CSS, images, fonts, og-image, favicon
├── locales/
│   ├── hu.json
│   ├── en.json
│   └── zh.json
├── scripts/
│   ├── seed_test_data.py    # fake guests for development
│   └── backup.sh            # nightly backup of wedding.db
├── tests/
├── .gitignore               # includes wedding.db
├── requirements.txt
└── README.md
```

---

## 11. Design (Figma)

1. **Moodboard:** ask your sister for 5–10 images she likes. Pull colours and feel from them.
2. **Design system first:** 2 fonts (check ő ű, plus a matching Chinese font), 4–6 colours, spacing, buttons, inputs.
3. **Mobile screens first** (390px wide), then desktop.
4. Screens: Hero, Schedule, Location, RSVP (+ error and success states), FAQ, Admin, link preview image, QR card.
5. Check one screen in all three languages. Hungarian words are long, and Chinese text is short, so the layout must handle both.

No generic gradients, no stock photos. Use real photos of the couple, lots of whitespace, and one signature detail (monogram, illustration, paper texture).

---

## 12. Build phases

**Phase 1: Setup**
- Answers from your sister, Figma design system + mobile screens
- GitHub repo, FastAPI "hello world" running locally
- Rent the VPS, get the "hello world" live on the domain with HTTPS. Do this early, so deployment isn't a surprise at the end.

**Phase 2: General version (open links)**
- SQLite schema + test data script
- Invite page `/i/{token}` with all "Must" sections
- RSVP: submit, seat limit, edit code, confirmation
- Hungarian only at first

**Phase 3: Admin**
- Login, create links, seat usage, RSVP list, allergy list, CSV export, QR codes

**Phase 4: Languages + polish**
- English and Chinese translations, language switch
- Link preview, add-to-calendar, animations, accessibility
- Test on real phones: iPhone Safari, Android Chrome, inside WhatsApp, Messenger and WeChat
- Test with 3–5 friends before sending to everyone

**Phase 5: Named links (personal)**
- Pre-filled names, "Send on WhatsApp" button

**Phase 6: Launch & after**
- Send links, send reminders before the deadline
- After the wedding: photo/thank-you mode, then delete personal data

Work backwards from the date: invitations usually go out **2–3 months before** the wedding, RSVP deadline about **4–6 weeks before**.

---

## 13. Definition of done

- [ ] Loads fast on a phone (Lighthouse 90+)
- [ ] Works inside WhatsApp, Messenger and WeChat browsers
- [ ] Link preview looks good
- [ ] All three languages look right, including ő ű and Chinese characters
- [ ] RSVP can't be broken: double submit, empty fields, wrong token, going over the seat limit, two people taking the last seat at once
- [ ] Your sister can manage links and see RSVPs without you
- [ ] CSV export works
- [ ] Accessible (contrast, labels, keyboard)
- [ ] No personal data reachable without a valid link
- [ ] Nightly backup works (and you've tested restoring it)
- [ ] Clean README: it's a portfolio piece afterwards

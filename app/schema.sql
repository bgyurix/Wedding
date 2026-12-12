-- Step 1 schema (see PLAN.md, section 5)

CREATE TABLE IF NOT EXISTS invite (
  id          INTEGER PRIMARY KEY,
  token       TEXT    NOT NULL UNIQUE,
  label       TEXT    NOT NULL,
  greeting    TEXT,
  max_guests  INTEGER NOT NULL CHECK (max_guests > 0),
  created_at  TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rsvp (
  id            INTEGER PRIMARY KEY,
  invite_id     INTEGER NOT NULL REFERENCES invite(id),
  attending     INTEGER NOT NULL CHECK (attending IN (0, 1)),
  guest_count   INTEGER NOT NULL CHECK (guest_count > 0),
  names         TEXT    NOT NULL,
  dietary_notes TEXT,
  message       TEXT,
  language      TEXT    NOT NULL CHECK (language IN ('hu', 'en', 'zh')),
  edit_code     TEXT    NOT NULL UNIQUE,
  created_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS rsvp_invite_id ON rsvp (invite_id);

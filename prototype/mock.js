/* Prototype-only data and a fake API.
   In phase 2 the server renders WEDDING_CONFIG into the page and MockApi is
   replaced by fetch() calls to the FastAPI endpoints (see app/routes/rsvp.py).
   Every method returns the same shape the real API will return. */

window.WEDDING_CONFIG = {
  localesPath: '../locales',
  siteUrl: 'https://barbaraesadam.hu', // placeholder domain
  timeZone: 'Europe/Budapest',
  weddingStart: '2027-05-15T12:00:00+02:00', // noon, Budapest time (CEST in May): the countdown ends and the calendar event starts then
  weddingEnd: '2027-05-16T03:00:00+02:00',
  rsvpDeadline: '2027-04-10T23:59:59+02:00',
  venue: {
    name: 'Mythos Resort', // as the map apps know it, in every language
    address: '2182 Domonyvölgy, Fenyő utca 47.',
    lat: 47.6294,
    lng: 19.4079,
  },
  palette: ['#a7b39a', '#d9c7a7', '#e3c4bb', '#7d8459', '#f3ead8'],
  bank: {
    account: '00000000-00000000-00000000', // placeholder
    holder: 'Barbara & Ádám',
  },
  contacts: [
    { key: 'bride', nameKey: 'couple.a', phone: '+36300000000', wechat: 'barbi-placeholder' }, // placeholder numbers and WeChat IDs
    { key: 'groom', nameKey: 'couple.b', phone: '+36300000001', wechat: 'adam-placeholder' },
  ],
};

// Admin dashboard sample data (same shape as GET /admin/api/overview will return).
window.MOCK_ADMIN = {
  invites: [
    { id: 1, token: 'k7Qx9p', label: 'Ádám kollégái', greeting: '', max_guests: 8, created_at: '2027-01-20' },
    { id: 2, token: 'Bm42Lz', label: 'Kovács család', greeting: '', max_guests: 4, created_at: '2027-01-20' },
    { id: 3, token: 'r9TfWc', label: 'Egyetemi barátok', greeting: '', max_guests: 10, created_at: '2027-01-21' },
    { id: 4, token: 'Hq3NvA', label: 'Barbara röplabdacsapata', greeting: '', max_guests: 6, created_at: '2027-01-22' },
    { id: 5, token: 'Z8pLme', label: 'Szabó szomszédok', greeting: '', max_guests: 4, created_at: '2027-01-22' },
    { id: 6, token: 'Yt6KdR', label: 'Kínai rokonok', greeting: '', max_guests: 5, created_at: '2027-01-25' },
  ],
  rsvps: [
    { id: 1, invite_id: 1, attending: true, guest_count: 2, names: ['Tóth Gábor', 'Tóth Eszter'], children: 0, diet: ['vegetarian'], dietary_notes: '', message: 'Nagyon várjuk!', language: 'hu', updated_at: '2027-02-03T18:12:00' },
    { id: 2, invite_id: 1, attending: true, guest_count: 1, names: ['Nagy Bence'], children: 0, diet: [], dietary_notes: 'diómentes', message: '', language: 'hu', updated_at: '2027-02-04T09:40:00' },
    { id: 3, invite_id: 1, attending: false, guest_count: 1, names: ['Szabó Lili'], children: 0, diet: [], dietary_notes: '', message: 'Sajnos külföldön leszek, de gondolok rátok!', language: 'hu', updated_at: '2027-02-05T21:03:00' },
    { id: 4, invite_id: 2, attending: true, guest_count: 4, names: ['Kovács János', 'Kovács Mária', 'Kovács Zsófi', 'Kovács Marci'], children: 2, diet: ['gluten_free'], dietary_notes: 'Mária: gluténmentes', message: '', language: 'hu', updated_at: '2027-02-06T12:30:00' },
    { id: 5, invite_id: 3, attending: true, guest_count: 2, names: ['Fekete Dóra', 'Horváth Gergő'], children: 0, diet: ['vegan'], dietary_notes: '', message: 'Hozzuk a tánccipőt!', language: 'hu', updated_at: '2027-02-08T20:15:00' },
    { id: 6, invite_id: 3, attending: true, guest_count: 1, names: ['Emily Carter'], children: 0, diet: [], dietary_notes: 'no shellfish', message: "Can't wait!", language: 'en', updated_at: '2027-02-09T08:05:00' },
    { id: 7, invite_id: 3, attending: false, guest_count: 1, names: ['Varga Máté'], children: 0, diet: [], dietary_notes: '', message: '', language: 'hu', updated_at: '2027-02-10T17:44:00' },
    { id: 8, invite_id: 4, attending: true, guest_count: 2, names: ['Kiss Réka', 'Molnár Tamás'], children: 0, diet: ['lactose_free'], dietary_notes: '', message: '', language: 'hu', updated_at: '2027-02-12T19:20:00' },
    { id: 9, invite_id: 6, attending: true, guest_count: 3, names: ['王伟', '李娜', '王小明'], children: 1, diet: [], dietary_notes: '', message: '祝你们新婚快乐！', language: 'zh', updated_at: '2027-02-14T11:11:00' },
    { id: 10, invite_id: 5, attending: true, guest_count: 1, names: ['Szabó Ilona'], children: 0, diet: [], dietary_notes: 'cukorbeteg', message: '', language: 'hu', updated_at: '2027-02-15T10:02:00' },
  ],
};

(function () {
  'use strict';

  // The invite this link belongs to. 3 of 8 seats are already taken.
  const INITIAL_INVITE = { token: 'k7Qx9p', max_guests: 8, seats_taken: 3 };

  // An existing reply, used when someone opens the form with an edit code.
  const SAMPLE_REPLY = {
    attending: true,
    guest_count: 2,
    names: ['Tóth Gábor', 'Tóth Eszter'],
    children: [false, false],
    diet: ['vegetarian'],
    dietary_notes: '',
    message: 'Nagyon várjuk!',
  };

  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
  let invite = { ...INITIAL_INVITE };
  let saved = null;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const seatsFor = (r) => (r && r.attending ? r.guest_count : 0);
  const normalize = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const pretty = (c) => `${c.slice(0, 4)}-${c.slice(4, 8)}`;

  function newEditCode() {
    // The server will use Python's `secrets` module. 256 % 32 === 0, so no modulo bias.
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return pretty(Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join(''));
  }

  window.MockApi = {
    getInvite() {
      return { ...invite };
    },

    reset() {
      invite = { ...INITIAL_INVITE };
      saved = null;
    },

    fillInvite() {
      invite.seats_taken = invite.max_guests;
    },

    // POST /api/rsvp
    async createRsvp(payload) {
      await wait(700);
      const free = invite.max_guests - invite.seats_taken;
      if (payload.attending && payload.guest_count > free) throw { code: 'seats_full' };
      saved = { ...payload, edit_code: newEditCode(), updated_at: new Date().toISOString() };
      invite.seats_taken += seatsFor(saved);
      return { rsvp: { ...saved }, invite: { ...invite } };
    },

    // PUT /api/rsvp
    async updateRsvp(payload) {
      await wait(700);
      if (!saved || saved.edit_code !== payload.edit_code) throw { code: 'not_found' };
      const free = invite.max_guests - invite.seats_taken + seatsFor(saved);
      if (payload.attending && payload.guest_count > free) throw { code: 'seats_full' };
      invite.seats_taken += seatsFor(payload) - seatsFor(saved);
      saved = { ...payload, updated_at: new Date().toISOString() };
      return { rsvp: { ...saved }, invite: { ...invite } };
    },

    // POST /api/rsvp/lookup
    async findByEditCode(code) {
      await wait(450);
      const n = normalize(code);
      if (saved && normalize(saved.edit_code) === n) return { ...saved };
      // Demo only: any 8-character code opens the sample reply (its 2 seats are
      // already part of seats_taken). The real server returns 404 for unknown codes.
      if (n.length === 8) {
        saved = { ...SAMPLE_REPLY, edit_code: pretty(n), updated_at: new Date().toISOString() };
        return { ...saved };
      }
      return null;
    },
  };
})();

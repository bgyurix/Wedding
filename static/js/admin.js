/* Admin dashboard. Reads window.MOCK_ADMIN in the prototype; in production the
   same data comes from the FastAPI admin endpoints. Hungarian only (used by the couple). */

(function () {
  'use strict';

  const CFG = window.WEDDING_CONFIG;
  const data = {
    invites: window.MOCK_ADMIN.invites.map((i) => ({ ...i })),
    rsvps: window.MOCK_ADMIN.rsvps.map((r) => ({ ...r })),
  };
  const ui = { filter: 'all', query: '' };

  const DIET_LABELS = {
    vegetarian: 'Vegetáriánus',
    vegan: 'Vegán',
    gluten_free: 'Gluténmentes',
    lactose_free: 'Laktózmentes',
  };
  const LANG_LABELS = { hu: 'HU', en: 'EN', zh: '中文' };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const nf = new Intl.NumberFormat('hu-HU');
  const df = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'style') node.setAttribute('style', value);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter((c) => c != null));
    return node;
  }

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  const inviteUrl = (token) => `${CFG.siteUrl}/i/${token}`;
  const inviteById = (id) => data.invites.find((i) => i.id === id);

  /* ------------------------------------------------------------------ */
  /* Derived numbers                                                    */
  /* ------------------------------------------------------------------ */

  function seatsUsed(inviteId) {
    return data.rsvps.filter((r) => r.invite_id === inviteId && r.attending).reduce((sum, r) => sum + r.guest_count, 0);
  }

  function totals() {
    const coming = data.rsvps.filter((r) => r.attending);
    const comingPeople = coming.reduce((s, r) => s + r.guest_count, 0);
    const children = coming.reduce((s, r) => s + (r.children || 0), 0);
    const declined = data.rsvps.filter((r) => !r.attending).reduce((s, r) => s + r.guest_count, 0);
    const capacity = data.invites.reduce((s, i) => s + i.max_guests, 0);
    // A "no" answer frees nothing up front; it just means those people won't come.
    const open = data.invites.reduce((s, i) => {
      const answered = data.rsvps.filter((r) => r.invite_id === i.id).reduce((a, r) => a + r.guest_count, 0);
      return s + Math.max(0, i.max_guests - answered);
    }, 0);
    const silentInvites = data.invites.filter((i) => !data.rsvps.some((r) => r.invite_id === i.id)).length;
    return { comingPeople, children, declined, capacity, open, silentInvites, replies: data.rsvps.length };
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                             */
  /* ------------------------------------------------------------------ */

  function renderOverview() {
    const t = totals();
    const deadline = new Date(CFG.rsvpDeadline);
    const days = Math.ceil((deadline - Date.now()) / 86400000);
    const deadlineText = new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }).format(deadline);
    $('#deadline-info').textContent = days > 0 ? `Visszajelzési határidő: ${deadlineText} · még ${nf.format(days)} nap` : `A visszajelzési határidő lejárt (${deadlineText}).`;

    $('#stat-coming').textContent = nf.format(t.comingPeople);
    $('#stat-coming-meta').textContent = t.children ? `ebből ${t.children} gyerek` : 'felnőttek';
    $('#stat-declined').textContent = nf.format(t.declined);
    $('#stat-open').textContent = nf.format(t.open);
    $('#stat-open-meta').textContent = t.silentInvites ? `${t.silentInvites} meghívóról még semmi` : 'minden meghívóról jött válasz';
    $('#stat-replies').textContent = nf.format(t.replies);
    $('#stat-replies-meta').textContent = `${data.invites.length} meghívóra`;

    const pct = t.capacity ? Math.round((t.comingPeople / t.capacity) * 100) : 0;
    $('#capacity-text').textContent = `${t.comingPeople} / ${t.capacity} (${pct}%)`;
    const bar = $('#capacity-bar');
    bar.style.setProperty('--p', `${pct}%`);
    bar.setAttribute('aria-valuemax', String(t.capacity));
    bar.setAttribute('aria-valuenow', String(t.comingPeople));
  }

  function renderInvites(highlightId) {
    const rows = data.invites.map((inv) => {
      const used = seatsUsed(inv.id);
      const replies = data.rsvps.filter((r) => r.invite_id === inv.id).length;
      const full = used >= inv.max_guests;
      const pct = Math.min(100, Math.round((used / inv.max_guests) * 100));

      return h(
        'tr',
        { class: inv.id === highlightId ? 'is-new' : null },
        h(
          'td',
          { class: 'cell-main', 'data-label': 'Megnevezés' },
          h('span', { class: 'cell-title', text: inv.label }),
          inv.greeting ? h('span', { class: 'cell-sub', text: `„${inv.greeting}”` }) : null
        ),
        h('td', { 'data-label': 'Link' }, h('span', { class: 'token' }, h('span', { text: '/i/' }), inv.token)),
        h(
          'td',
          { class: 'seats-cell', 'data-label': 'Helyek' },
          h(
            'div',
            {},
            h('div', { class: 'seats-cell__text' }, h('strong', { text: `${used} / ${inv.max_guests}` }), full ? h('span', { class: 'pill pill--full', text: 'Betelt' }) : h('em', { text: `${inv.max_guests - used} szabad` })),
            h('div', { class: `bar${full ? ' is-full' : ''}`, style: `--p:${pct}%`, role: 'progressbar', 'aria-label': `${inv.label}: ${used} / ${inv.max_guests} hely`, 'aria-valuemin': '0', 'aria-valuemax': String(inv.max_guests), 'aria-valuenow': String(used) }, h('span', { class: 'bar__fill' }))
          )
        ),
        h('td', { class: 'num', 'data-label': 'Válaszok', text: String(replies) }),
        h(
          'td',
          { class: 'cell-actions' },
          h(
            'div',
            { class: 'row-actions' },
            h('button', { type: 'button', class: 'a-btn', onclick: () => copyLink(inv) }, 'Link másolása'),
            h('button', { type: 'button', class: 'a-btn', onclick: () => openQr(inv), 'aria-label': `QR-kód: ${inv.label}` }, 'QR')
          )
        )
      );
    });
    $('#invites-table tbody').replaceChildren(...rows);
  }

  function filteredRsvps() {
    const q = ui.query.trim().toLowerCase();
    return data.rsvps
      .filter((r) => (ui.filter === 'all' ? true : ui.filter === 'yes' ? r.attending : !r.attending))
      .filter((r) => {
        if (!q) return true;
        const inv = inviteById(r.invite_id);
        return r.names.join(' ').toLowerCase().includes(q) || (inv && inv.label.toLowerCase().includes(q));
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  function renderResponses() {
    const list = filteredRsvps();
    const rows = list.map((r) => {
      const inv = inviteById(r.invite_id);
      const dietTags = r.diet.map((d) => h('span', { class: 'tag', text: DIET_LABELS[d] || d }));
      if (r.dietary_notes) dietTags.push(h('span', { class: 'tag', text: r.dietary_notes }));
      return h(
        'tr',
        {},
        h(
          'td',
          { class: 'cell-main', 'data-label': 'Nevek' },
          h('span', { class: 'cell-title', text: r.names.join(', ') }),
          r.message ? h('span', { class: 'cell-sub', text: `„${r.message}”` }) : null
        ),
        h('td', { 'data-label': 'Meghívó', text: inv ? inv.label : '—' }),
        h('td', { 'data-label': 'Válasz' }, h('span', { class: `pill ${r.attending ? 'pill--yes' : 'pill--no'}`, text: r.attending ? 'Jön' : 'Nem jön' })),
        h('td', { class: 'num', 'data-label': 'Fő', text: r.attending ? (r.children ? `${r.guest_count} (${r.children} gyerek)` : String(r.guest_count)) : '—' }),
        h('td', { 'data-label': 'Étkezés' }, dietTags.length ? h('div', { class: 'tags' }, ...dietTags) : h('span', { class: 'muted', text: '—' })),
        h('td', { 'data-label': 'Nyelv' }, h('span', { class: 'lang-code', text: LANG_LABELS[r.language] || r.language })),
        h('td', { 'data-label': 'Dátum', text: df.format(new Date(r.updated_at)) })
      );
    });
    $('#responses-table tbody').replaceChildren(...rows);
    $('#responses-empty').hidden = list.length > 0;
    $('#responses-count').textContent = `${list.length} / ${data.rsvps.length} visszajelzés látszik`;
  }

  function renderDiet() {
    const coming = data.rsvps.filter((r) => r.attending);
    const counts = Object.keys(DIET_LABELS).map((key) => [key, coming.filter((r) => r.diet.includes(key)).length]);
    const children = coming.reduce((s, r) => s + (r.children || 0), 0);

    $('#diet-counts').replaceChildren(
      ...counts.map(([key, n]) => h('li', {}, h('span', { text: DIET_LABELS[key] }), h('strong', { text: String(n) }))),
      h('li', {}, h('span', { text: 'Gyerekmenü (12 év alatt)' }), h('strong', { text: String(children) }))
    );

    const notes = coming.filter((r) => r.dietary_notes);
    $('#diet-notes').replaceChildren(
      ...(notes.length
        ? notes.map((r) => h('li', {}, h('strong', { text: r.dietary_notes }), h('span', { text: `${r.names.join(', ')} · ${inviteById(r.invite_id)?.label || ''}` })))
        : [h('li', { class: 'muted', text: 'Nincs egyéni megjegyzés.' })])
    );
  }

  function renderAll(highlightId) {
    renderOverview();
    renderInvites(highlightId);
    renderResponses();
    renderDiet();
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                            */
  /* ------------------------------------------------------------------ */

  async function copyLink(inv) {
    toast((await copyText(inviteUrl(inv.token))) ? `Link kimásolva: ${inv.label}` : inviteUrl(inv.token));
  }

  let qrInvite = null;
  function openQr(inv) {
    qrInvite = inv;
    $('#qr-label').textContent = inv.label;
    $('#qr-link').textContent = inviteUrl(inv.token);
    $('#qr-dialog').showModal();
  }

  function newToken() {
    // Same alphabet as Python's secrets.token_urlsafe; the server makes the real one.
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  }

  function initInviteDialog() {
    const dialog = $('#invite-dialog');
    const form = $('#invite-form');

    $('#new-invite-btn').addEventListener('click', () => {
      form.reset();
      $$('.a-field__error', form).forEach((e) => (e.hidden = true));
      $$('.a-input', form).forEach((i) => i.removeAttribute('aria-invalid'));
      dialog.showModal();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = form.label.value.trim();
      const max = Number(form.max_guests.value);
      const greeting = form.greeting.value.trim();
      let ok = true;

      const flag = (input, bad) => {
        input.setAttribute('aria-invalid', String(bad));
        $('.a-field__error', input.closest('.a-field')).hidden = !bad;
        if (bad && ok) input.focus();
        if (bad) ok = false;
      };
      flag(form.label, !label);
      flag(form.max_guests, !Number.isInteger(max) || max < 1 || max > 30);
      if (!ok) return;

      const inv = { id: Math.max(0, ...data.invites.map((i) => i.id)) + 1, token: newToken(), label, greeting, max_guests: max, created_at: new Date().toISOString() };
      data.invites.unshift(inv);
      dialog.close();
      renderAll(inv.id);
      const copied = await copyText(inviteUrl(inv.token));
      toast(copied ? 'Meghívó létrehozva – a link a vágólapon' : 'Meghívó létrehozva');
    });

    $$('[data-close]').forEach((btn) => btn.addEventListener('click', () => btn.closest('dialog').close()));
    $('#qr-copy').addEventListener('click', () => qrInvite && copyLink(qrInvite));
  }

  function exportCsv() {
    // Semicolon + BOM: opens correctly in Hungarian Excel, with accents intact.
    const header = ['Nevek', 'Meghívó', 'Válasz', 'Fő', 'Gyerekek', 'Étkezés', 'Megjegyzés', 'Üzenet', 'Nyelv', 'Módosítva'];
    const cell = (v) => {
      const s = String(v ?? '');
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = filteredRsvps().map((r) =>
      [
        r.names.join(', '),
        inviteById(r.invite_id)?.label || '',
        r.attending ? 'Jön' : 'Nem jön',
        r.attending ? r.guest_count : 0,
        r.children || 0,
        r.diet.map((d) => DIET_LABELS[d] || d).join(', '),
        r.dietary_notes,
        r.message,
        r.language,
        r.updated_at.replace('T', ' ').slice(0, 16),
      ]
        .map(cell)
        .join(';')
    );
    const csv = '﻿' + [header.join(';'), ...lines].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: `visszajelzesek-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${lines.length} sor exportálva`);
  }

  async function copyDietList() {
    const coming = data.rsvps.filter((r) => r.attending);
    const lines = ['Étkezési igények', ''];
    Object.entries(DIET_LABELS).forEach(([key, label]) => {
      const n = coming.filter((r) => r.diet.includes(key)).length;
      if (n) lines.push(`${label}: ${n} visszajelzés`);
    });
    const kids = coming.reduce((s, r) => s + (r.children || 0), 0);
    if (kids) lines.push(`Gyerekmenü: ${kids} fő`);
    const notes = coming.filter((r) => r.dietary_notes);
    if (notes.length) {
      lines.push('', 'Egyéni:');
      notes.forEach((r) => lines.push(`– ${r.names.join(', ')}: ${r.dietary_notes}`));
    }
    toast((await copyText(lines.join('\n'))) ? 'Lista a vágólapon – mehet a vendéglátónak' : 'A másolás nem sikerült');
  }

  function initToolbar() {
    $('#search').addEventListener('input', (e) => {
      ui.query = e.target.value;
      renderResponses();
    });
    $$('[data-filter]').forEach((btn) =>
      btn.addEventListener('click', () => {
        ui.filter = btn.dataset.filter;
        $$('[data-filter]').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
        renderResponses();
      })
    );
    $('#export-csv').addEventListener('click', exportCsv);
    $('#copy-diet').addEventListener('click', copyDietList);
  }

  // Highlight the tab of the section in view
  function initTabs() {
    if (!('IntersectionObserver' in window)) return;
    const links = $$('.a-tabs a');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${entry.target.id}`)));
        });
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );
    $$('.a-section').forEach((s) => observer.observe(s));
  }

  renderAll();
  initInviteDialog();
  initToolbar();
  initTabs();
})();

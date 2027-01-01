/* Invitation page behaviour: languages, cover, countdown, RSVP form.
   Plain JavaScript, no build step. Data comes from window.WEDDING_CONFIG and
   window.MockApi (prototype/mock.js); in production the same calls go to FastAPI. */

(function () {
  'use strict';

  const CFG = window.WEDDING_CONFIG;
  const API = window.MockApi;

  const LANGS = {
    hu: { html: 'hu', intl: 'hu-HU', og: 'hu_HU' },
    en: { html: 'en', intl: 'en-GB', og: 'en_GB' },
    zh: { html: 'zh-Hans', intl: 'zh-CN', og: 'zh_CN' },
  };
  const DEFAULT_LANG = 'hu';
  const ZH_FONT_URL = 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500&family=Noto+Serif+SC:wght@300;400;500&display=swap';

  const $ = (sel, root = document) => root.querySelector(sel);
  // The save-the-date page leaves some sections out; skip their code there.
  const has = (sel) => !!document.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    lang: DEFAULT_LANG,
    dict: null,
    cache: {},
    firstRender: true,
    invite: API.getInvite(),
    closedOverride: false,
    saved: null, // the guest's submitted reply
    editing: false,
    attending: null, // 'yes' | 'no' | null
    count: 1,
    names: [],
    children: [],
  };

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */

  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'style') node.setAttribute('style', value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter((c) => c != null));
    return node;
  }

  let toastTimer;
  function toast(message, ms = 2200) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), ms);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for older in-app browsers
      const ta = h('textarea', { style: 'position:fixed;opacity:0' });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Motion                                                             */
  /* ------------------------------------------------------------------ */

  const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'; // soft "ease-out-quint"
  const DURATION = 520;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Smoothly open or close an element by animating its height (and bottom margin,
  // so nothing jumps). Interrupting an animation continues from where it is.
  function slide(el, show, { duration = DURATION } = {}) {
    if (!el) return Promise.resolve();
    const isShown = !el.hidden && el.dataset.sliding !== 'out';
    if (show === isShown && !el._slide) return Promise.resolve();

    const from = el.hidden ? 0 : el.getBoundingClientRect().height;
    const fromOpacity = el.hidden ? 0 : Number(getComputedStyle(el).opacity);
    if (el._slide) el._slide.cancel();

    if (reduceMotion) {
      el.hidden = !show;
      delete el.dataset.sliding;
      return Promise.resolve();
    }

    el.hidden = false;
    el.dataset.sliding = show ? 'in' : 'out';
    const cs = getComputedStyle(el);
    const full = { mt: cs.marginTop, mb: cs.marginBottom, pt: cs.paddingTop, pb: cs.paddingBottom };
    const none = { mt: '0px', mb: '0px', pt: '0px', pb: '0px' };
    const to = show ? el.scrollHeight : 0;
    const a = from === 0 ? none : full;
    const b = show ? full : none;
    const isBorderBox = cs.boxSizing === 'border-box';

    el.style.overflow = 'hidden';
    const anim = el.animate(
      [
        { height: `${from}px`, marginTop: a.mt, marginBottom: a.mb, paddingTop: isBorderBox ? a.pt : full.pt, paddingBottom: isBorderBox ? a.pb : full.pb, opacity: fromOpacity },
        { height: `${to}px`, marginTop: b.mt, marginBottom: b.mb, paddingTop: isBorderBox ? b.pt : full.pt, paddingBottom: isBorderBox ? b.pb : full.pb, opacity: show ? 1 : 0 },
      ],
      { duration, easing: EASE }
    );
    el._slide = anim;

    return anim.finished
      .then(() => {
        el.style.overflow = '';
        if (!show) el.hidden = true;
        delete el.dataset.sliding;
        el._slide = null;
      })
      .catch(() => {}); // cancelled by a newer animation
  }

  // A small side-to-side nudge to point at a field that needs attention.
  function nudge(el) {
    if (!el || reduceMotion) return;
    el.animate(
      [{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }],
      { duration: 420, easing: 'ease-out' }
    );
  }

  // A gentle fade-and-rise for content that has just changed.
  function rise(el, { delay = 0, distance = 10, duration = 600 } = {}) {
    if (!el || reduceMotion) return;
    el.animate(
      [
        { opacity: 0, transform: `translateY(${distance}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration, delay, easing: EASE, fill: 'backwards' }
    );
  }

  /* ------------------------------------------------------------------ */
  /* i18n                                                               */
  /* ------------------------------------------------------------------ */

  async function loadDict(lang) {
    if (state.cache[lang]) return state.cache[lang];
    const res = await fetch(`${CFG.localesPath}/${lang}.json`);
    if (!res.ok) throw new Error(`Could not load locale "${lang}" (${res.status})`);
    state.cache[lang] = await res.json();
    return state.cache[lang];
  }

  function lookup(key) {
    return key.split('.').reduce((obj, part) => (obj == null ? undefined : obj[part]), state.dict);
  }

  // t('rsvp.seats_left', { n: 5 }) — supports {placeholders} and plural objects { one, other }.
  function t(key, vars = {}) {
    let value = lookup(key);
    if (value === undefined) {
      console.warn(`[i18n] missing key "${key}" for "${state.lang}"`);
      return key;
    }
    if (value && typeof value === 'object' && !Array.isArray(value) && 'other' in value) {
      const rule = new Intl.PluralRules(LANGS[state.lang].intl).select(vars.n ?? 0);
      value = value[rule] ?? value.other;
    }
    if (typeof value !== 'string') return value;
    return value.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? vars[name] : `{${name}}`));
  }

  function formatDate(iso, options) {
    return new Intl.DateTimeFormat(LANGS[state.lang].intl, { timeZone: CFG.timeZone, ...options }).format(new Date(iso));
  }

  function loadZhFont() {
    if ($('#zh-font')) return;
    document.head.append(h('link', { id: 'zh-font', rel: 'stylesheet', href: ZH_FONT_URL }));
  }

  function initialLang() {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (fromUrl && LANGS[fromUrl]) return fromUrl;
    try {
      const stored = localStorage.getItem('lang');
      if (stored && LANGS[stored]) return stored;
    } catch {}
    if ((navigator.language || '').toLowerCase().startsWith('zh')) return 'zh';
    return DEFAULT_LANG;
  }

  async function setLang(lang) {
    if (!LANGS[lang]) lang = DEFAULT_LANG;
    let dict;
    try {
      dict = await loadDict(lang);
    } catch (err) {
      console.error(err);
      if (lang !== DEFAULT_LANG) return setLang(DEFAULT_LANG);
      return; // keep the Hungarian text that is already in the HTML
    }
    const changing = !state.firstRender && lang !== state.lang;
    $$('[data-lang]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang)));
    moveLangThumbs();

    // Fade the text out, swap the language, fade it back in.
    if (changing && !reduceMotion) {
      document.body.classList.add('is-switching-lang');
      await wait(220);
    }
    state.lang = lang;
    state.dict = dict;
    document.documentElement.lang = LANGS[lang].html;
    if (lang === 'zh') loadZhFont();
    try {
      localStorage.setItem('lang', lang);
    } catch {}
    render();
    document.body.classList.remove('is-switching-lang');
    requestAnimationFrame(moveLangThumbs); // widths change with the font
  }

  // The dark pill in the language switch slides to the selected language.
  function initLangThumbs() {
    $$('.lang').forEach((group) => {
      if (!$('.lang__thumb', group)) group.prepend(h('span', { class: 'lang__thumb', 'aria-hidden': 'true' }));
    });
    moveLangThumbs();
    window.addEventListener('resize', moveLangThumbs, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveLangThumbs);
  }

  function moveLangThumbs() {
    $$('.lang').forEach((group) => {
      const thumb = $('.lang__thumb', group);
      const active = $('[aria-pressed="true"]', group);
      if (!thumb || !active) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.transform = `translateX(${active.offsetLeft - 3}px)`;
    });
  }

  function applyStaticText() {
    $$('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    $$('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        el.setAttribute(attr, t(key));
      });
    });
    document.title = t('meta.title');
    $('meta[name="description"]').setAttribute('content', t('meta.description'));
    $('meta[property="og:title"]').setAttribute('content', t('meta.title'));
    $('meta[property="og:description"]').setAttribute('content', t('meta.description'));
    $('meta[property="og:locale"]').setAttribute('content', LANGS[state.lang].og);
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                          */
  /* ------------------------------------------------------------------ */

  function render() {
    applyStaticText();
    renderDates();
    if (has('#timeline')) renderSchedule();
    if (has('#address')) renderLocation();
    if (has('#palette')) renderPalette();
    if (has('#gifts-toggle')) renderBank();
    if (has('#faq-list')) renderFaq();
    if (has('#contacts')) renderContacts();
    tickCountdown();
    if (rsvp.form) rsvp.renderLanguage();
    observeReveal();
    state.firstRender = false;
  }

  function renderDates() {
    const longDate = formatDate(CFG.weddingStart, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    $('#hero-date').textContent = longDate;
    if (has('#std-date')) $('#std-date').textContent = formatDate(CFG.weddingStart, { year: 'numeric', month: 'long', day: 'numeric' });
    if (has('#schedule-date')) $('#schedule-date').textContent = longDate;
    $('#footer-date').textContent = formatDate(CFG.weddingStart, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  function revealClass() {
    return state.firstRender ? 'reveal' : 'reveal is-visible';
  }

  function renderSchedule() {
    const items = t('schedule.items');
    $('#timeline').replaceChildren(
      ...items.map((item, i) =>
        h(
          'li',
          { class: `timeline__item ${revealClass()}`, style: `transition-delay:${i * 70}ms` },
          h('span', { class: 'timeline__time', text: item.time }),
          h('span', { class: 'timeline__dot', 'aria-hidden': 'true' }),
          h('div', {}, h('h3', { class: 'timeline__title', text: item.title }), h('p', { class: 'timeline__text', text: item.text }))
        )
      )
    );
  }

  function renderLocation() {
    const { lat, lng, address } = CFG.venue;
    const name = CFG.venue.name || t('location.name');
    const query = encodeURIComponent(`${name}, ${address}`);
    $('#address').textContent = address;
    if (has('#coords')) $('#coords').textContent = t('location.coords', { lat: lat.toFixed(2), lng: lng.toFixed(2) });
    const note = t('location.address_note');
    $('#address-note').textContent = note;
    $('#address-note').hidden = !note;
    if (has('#location-notes')) $('#location-notes').replaceChildren(...t('location.notes').map((text) => h('li', { text })));
    // search by name and address, so the maps open the resort's own listing
    $('#map-google').href = `https://www.google.com/maps/search/?api=1&query=${query}`;
    if (has('#map-apple')) $('#map-apple').href = `https://maps.apple.com/?q=${encodeURIComponent(name)}&address=${encodeURIComponent(address)}&ll=${lat},${lng}`;
  }

  function renderPalette() {
    const names = t('dresscode.palette');
    $('#palette').replaceChildren(
      ...CFG.palette.map((hex, i) => h('li', { class: 'swatch' }, h('i', { style: `--c:${hex}`, 'aria-hidden': 'true' }), h('span', { text: names[i] || '' })))
    );
  }

  function renderBank() {
    $('#bank-account').textContent = CFG.bank.account;
    $('#bank-holder').textContent = CFG.bank.holder;
    const open = $('#gifts-toggle').getAttribute('aria-expanded') === 'true';
    $('#gifts-toggle span').textContent = t(open ? 'gifts.hide' : 'gifts.show');
  }

  function renderFaq() {
    const openIndexes = $$('#faq-list details').map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0);
    $('#faq-list').replaceChildren(
      ...t('faq.items').map((item, i) => {
        const details = h(
          'details',
          { class: 'faq__item' },
          h('summary', {}, h('span', { class: 'faq__q', text: item.q }), h('span', { class: 'faq__icon', 'aria-hidden': 'true' })),
          h('div', { class: 'faq__body' }, h('p', { class: 'faq__a', text: item.a }))
        );
        const open = openIndexes.includes(i);
        details.open = open;
        details.classList.toggle('is-open', open);
        return details;
      })
    );
  }

  // Animated <details>: the answer slides open/closed, the + turns into a −.
  function initFaq() {
    if (!has('#faq-list')) return;
    $('#faq-list').addEventListener('click', (e) => {
      const summary = e.target.closest('summary');
      if (!summary) return;
      e.preventDefault();
      toggleDetails(summary.parentElement);
    });
  }

  function toggleDetails(details) {
    const body = $('.faq__body', details);
    const opening = !details.classList.contains('is-open');
    details.classList.toggle('is-open', opening);

    if (reduceMotion) {
      details.open = opening;
      return;
    }

    const from = details.open ? body.getBoundingClientRect().height : 0;
    if (body._anim) body._anim.cancel();
    details.open = true; // must be open to measure and show the content
    const to = opening ? body.scrollHeight : 0;
    const answer = $('.faq__a', body);

    body._anim = body.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: opening ? 560 : 440, easing: EASE });
    answer.animate(
      opening
        ? [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }]
        : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }],
      { duration: opening ? 560 : 320, delay: opening ? 80 : 0, easing: EASE, fill: 'both' }
    );
    body._anim.finished
      .then(() => {
        body._anim = null;
        if (!opening) details.open = false;
      })
      .catch(() => {});
  }

  // "Kérdésetek van?": the bride & the groom, each a button that opens a chat
  // with them. WhatsApp, with a short greeting already typed; in Chinese
  // WeChat instead (it has no link that opens a chat, so the button copies
  // their WeChat ID and opens the app, where it can be pasted into search).
  const ICONS = {
    whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2Zm0 17.7c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.6-.6Z"/></svg>',
    wechat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9.1 3.5C5 3.5 1.7 6.3 1.7 9.7c0 2 1.1 3.7 2.8 4.9l-.7 2.1 2.5-1.3c.9.3 1.8.4 2.8.4h.5a5.6 5.6 0 0 1-.2-1.5c0-3.3 3.1-6 7-6h.5c-.6-2.8-3.6-4.8-7.1-4.8ZM6.6 8.6a.9.9 0 1 1 0-1.9.9.9 0 0 1 0 1.9Zm5 0a.9.9 0 1 1 0-1.9.9.9 0 0 1 0 1.9Zm11.7 5.7c0-2.8-2.8-5.1-6.2-5.1s-6.2 2.3-6.2 5.1 2.8 5.1 6.2 5.1c.7 0 1.4-.1 2.1-.3l2 1.1-.5-1.8c1.6-1 2.6-2.5 2.6-4.1Zm-8.2-.9a.8.8 0 1 1 0-1.5.8.8 0 0 1 0 1.5Zm4 0a.8.8 0 1 1 0-1.5.8.8 0 0 1 0 1.5Z"/></svg>',
  };

  function renderContacts() {
    const wechat = state.lang === 'zh' && CFG.contacts.some((c) => c.wechat);
    const buttons = CFG.contacts.map((c) => {
      const name = t(c.nameKey);
      const useWechat = wechat && c.wechat;
      const icon = h('span', { class: 'ask__icon' });
      icon.innerHTML = useWechat ? ICONS.wechat : ICONS.whatsapp;
      const props = { class: 'ask' };
      if (useWechat) {
        props.href = 'weixin://';
        props['aria-label'] = `${t(`contact.ask_${c.key}`)} · 微信 ${c.wechat}`;
      } else {
        // a phone number opens the chat straight away with the greeting typed;
        // without one, their own WhatsApp link (e.g. the wa.me/qr/… contact
        // link from WhatsApp's "Share profile") is used as it is
        props.href = c.phone
          ? `https://wa.me/${c.phone.replace(/\D/g, '')}?text=${encodeURIComponent(t('contact.message', { name }))}`
          : c.whatsapp;
        props.target = '_blank';
        props.rel = 'noopener';
      }
      const btn = h(
        'a',
        props,
        h('span', { class: 'ask__name', text: name }),
        h('span', { class: 'ask__label' }, icon, t(`contact.ask_${c.key}`))
      );
      if (useWechat) {
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          await copyText(c.wechat);
          toast(t('contact.wechat_copied', { id: c.wechat }), 4200);
          // inside WeChat itself there is nothing to open: just paste into search
          if (!/MicroMessenger/i.test(navigator.userAgent)) setTimeout(() => { location.href = 'weixin://'; }, 700);
        });
      }
      return btn;
    });
    // bride & groom, with the same script ampersand as the names at the top
    const amp = h('span', { class: 'contacts__amp', 'aria-hidden': 'true', text: '&' });
    $('#contacts').replaceChildren(...(buttons.length === 2 ? [buttons[0], amp, buttons[1]] : buttons));
    const note = $('#contact-note');
    if (note) note.textContent = t(wechat ? 'contact.note_wechat' : 'contact.note_whatsapp');
  }



  /* ------------------------------------------------------------------ */
  /* Scroll reveal                                                      */
  /* ------------------------------------------------------------------ */

  const revealObserver =
    'IntersectionObserver' in window && !reduceMotion
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              const el = entry.target;
              el.classList.add('is-visible');
              revealObserver.unobserve(el);
              // Once it has arrived, drop the slow entrance transition so hover effects feel quick.
              el.addEventListener(
                'transitionend',
                (e) => {
                  if (e.target === el && e.propertyName === 'transform') el.classList.remove('reveal', 'is-visible');
                },
                { once: false }
              );
            });
          },
          { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
        )
      : null;

  function observeReveal() {
    $$('.reveal:not(.is-visible)').forEach((el) => (revealObserver ? revealObserver.observe(el) : el.classList.add('is-visible')));
  }

  /* ------------------------------------------------------------------ */
  /* Cover                                                              */
  /* ------------------------------------------------------------------ */

  const cover = {
    init() {
      // The save-the-date page has no cover: its second screen plays its
      // entrance when it scrolls into view.
      if (!has('#cover')) {
        const hero = $('.hero');
        if (!hero) return;
        if (!('IntersectionObserver' in window)) return this.playHero();
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            this.playHero();
          }
        }, { threshold: 0.2 });
        io.observe(hero);
        return;
      }
      $('#cover-open').addEventListener('click', () => this.open());
      let seen = false;
      try {
        seen = sessionStorage.getItem('cover-opened') === '1';
      } catch {}
      if (seen) {
        $('#cover').hidden = true;
        this.playHero();
      } else {
        document.documentElement.classList.add('is-locked');
      }
    },

    open() {
      const el = $('#cover');
      try {
        sessionStorage.setItem('cover-opened', '1');
      } catch {}
      document.documentElement.classList.remove('is-locked');
      el.classList.add('is-leaving');
      const done = () => {
        el.hidden = true;
        $('#main').focus({ preventScroll: true });
      };
      if (reduceMotion) done();
      else el.addEventListener('transitionend', done, { once: true });
      this.playHero();
    },

    show() {
      const el = $('#cover');
      try {
        sessionStorage.removeItem('cover-opened');
      } catch {}
      window.scrollTo({ top: 0 });
      $('.hero').classList.remove('is-in');
      el.hidden = false;
      el.classList.remove('is-leaving');
      document.documentElement.classList.add('is-locked');
      $('#cover-open').focus();
    },

    playHero() {
      requestAnimationFrame(() => $('.hero').classList.add('is-in'));
    },
  };

  /* ------------------------------------------------------------------ */
  /* Countdown, calendar, location, gifts                               */
  /* ------------------------------------------------------------------ */

  function tickCountdown() {
    const diff = new Date(CFG.weddingStart).getTime() - Date.now();
    const done = diff <= 0;
    $('#countdown').hidden = done;
    $('#countdown-today').hidden = !done;
    if (done) return;
    const values = {
      days: Math.floor(diff / 86400000),
      hours: Math.floor(diff / 3600000) % 24,
      minutes: Math.floor(diff / 60000) % 60,
    };
    $$('#countdown [data-unit]').forEach((el) => {
      const v = values[el.dataset.unit];
      const text = el.dataset.unit === 'days' ? String(v) : String(v).padStart(2, '0');
      if (el.textContent === text) return;
      const first = el.textContent === '–';
      el.textContent = text;
      if (!first) rise(el, { distance: 8, duration: 700 }); // soft tick when a number changes
    });
  }

  // Android: Google Calendar won't open an .ics file, so open its own "new event"
  // page instead (the app, or the website when the app isn't there). iPhones and
  // computers get the .ics file, which opens the phone's "Add to Calendar" sheet.
  // Chat apps' built-in browsers (Messenger, Instagram, WeChat…) often block both,
  // so there guests also get a hint to open the page in their own browser.
  const UA = navigator.userAgent;
  const IS_ANDROID = /Android/i.test(UA);
  const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|MicroMessenger|WeChat|Line\/|Snapchat|TikTok|musical_ly/i.test(UA);

  function addToCalendar() {
    if (IN_APP) toast(t('calendar.in_app'), 6000);
    if (IS_ANDROID) googleCalendar();
    else downloadCalendar();
  }

  function googleCalendar() {
    const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const q = new URLSearchParams({
      action: 'TEMPLATE',
      text: t('calendar.title'),
      dates: `${stamp(CFG.weddingStart)}/${stamp(CFG.weddingEnd)}`,
      ctz: CFG.timeZone,
      location: `${CFG.venue.name || t('location.name')}, ${CFG.venue.address}`,
      details: t('calendar.description'),
    });
    const a = h('a', { href: `https://calendar.google.com/calendar/render?${q}`, target: '_blank', rel: 'noopener' });
    document.body.append(a);
    a.click();
    a.remove();
  }

  function downloadCalendar() {
    const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const esc = (s) => String(s).replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Barbara & Adam//Wedding//HU',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:wedding-2027-05-15@barbaraesadam.hu',
      `DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${stamp(CFG.weddingStart)}`,
      `DTEND:${stamp(CFG.weddingEnd)}`,
      `SUMMARY:${esc(t('calendar.title'))}`,
      `LOCATION:${esc(`${t('location.name')}, ${CFG.venue.address}`)}`,
      `GEO:${CFG.venue.lat};${CFG.venue.lng}`,
      `DESCRIPTION:${esc(t('calendar.description'))}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = h('a', { href: url, download: 'eskuvo-2027-05-15.ics' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function initStaticActions() {
    $('#add-calendar').addEventListener('click', addToCalendar);

    if (has('#copy-address')) $('#copy-address').addEventListener('click', async () => {
      if (await copyText(CFG.venue.address)) toast(t('location.copied'));
    });

    if (has('#gifts-toggle')) $('#gifts-toggle').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      slide($('#bank'), open);
      renderBank();
    });

    if (has('#copy-account')) $('#copy-account').addEventListener('click', async () => {
      if (await copyText(CFG.bank.account.replace(/-/g, ''))) toast(t('common.copied'));
    });

    $$('[data-open-dialog]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const dialog = document.getElementById(btn.dataset.openDialog);
        if (dialog && typeof dialog.showModal === 'function') dialog.showModal();
      })
    );

    $$('[data-lang]').forEach((btn) => btn.addEventListener('click', () => setLang(btn.dataset.lang)));
  }

  /* ------------------------------------------------------------------ */
  /* Top bar + sticky RSVP button                                       */
  /* ------------------------------------------------------------------ */

  function initScrollUi() {
    const topbar = $('#topbar');
    const onScroll = () => topbar.classList.toggle('is-solid', window.scrollY > 16);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (!('IntersectionObserver' in window) || !has('#sticky-cta') || !has('#rsvp')) return;
    const sticky = $('#sticky-cta');
    let heroVisible = true;
    let rsvpVisible = false;
    const update = () => {
      sticky.classList.toggle('is-visible', !heroVisible && !rsvpVisible);
    };
    new IntersectionObserver(([e]) => {
      heroVisible = e.isIntersecting;
      update();
    }, { rootMargin: '-64px 0px 0px 0px' }).observe($('.hero'));
    new IntersectionObserver(([e]) => {
      rsvpVisible = e.isIntersecting;
      update();
    }).observe($('#rsvp'));
  }

  /* ------------------------------------------------------------------ */
  /* RSVP                                                               */
  /* ------------------------------------------------------------------ */

  const rsvp = {
    form: null,
    view: 'form',

    init() {
      this.form = $('#rsvp-form');
      if (!this.form) return;

      this.form.addEventListener('change', (e) => {
        if (e.target.name === 'attending') this.setAttending(e.target.value);
      });

      this.form.addEventListener('input', (e) => {
        if (e.target.matches('.guest input[type="text"]')) this.clearFieldError(e.target);
      });

      $$('[data-step]', this.form).forEach((btn) => btn.addEventListener('click', () => this.setCount(state.count + Number(btn.dataset.step))));

      this.form.addEventListener('submit', (e) => this.submit(e));
      $('#edit-rsvp').addEventListener('click', () => this.startEdit(state.saved));
      $('#cancel-edit').addEventListener('click', () => {
        state.editing = false;
        this.decideView();
      });

      $('#copy-code').addEventListener('click', async () => {
        if (await copyText(state.saved.edit_code)) toast(t('common.copied'));
      });

      $$('[data-code-form]').forEach((f) => f.addEventListener('submit', (e) => this.openByCode(e)));

      this.decideView();
      this._ready = true;
    },

    remaining() {
      let free = state.invite.max_guests - state.invite.seats_taken;
      if (state.editing && state.saved && state.saved.attending) free += state.saved.guest_count;
      return Math.max(0, free);
    },

    isClosed() {
      return state.closedOverride || Date.now() > new Date(CFG.rsvpDeadline).getTime();
    },

    decideView() {
      if (state.saved && !state.editing) return this.show('success');
      if (this.isClosed()) return this.show('closed');
      if (this.remaining() <= 0 && !state.editing) return this.show('full');
      return this.show('form');
    },

    // Show/hide part of the form: slides, unless the whole view is being swapped.
    reveal(el, show) {
      if (this._instant || !this._ready) {
        if (el._slide) el._slide.cancel();
        el._slide = null;
        delete el.dataset.sliding;
        el.style.overflow = '';
        el.hidden = !show;
        return;
      }
      slide(el, show);
    },

    show(view, { focus = false } = {}) {
      const card = $('#rsvp .rsvp-card');
      const animate = this._ready && !reduceMotion && view !== this.view;
      const fromHeight = animate ? card.getBoundingClientRect().height : 0;

      this.view = view;
      this._instant = true; // build the new view in its final state, then animate the card
      $$('#rsvp [data-view]').forEach((el) => (el.hidden = el.dataset.view !== view));
      if (view === 'form') this.renderForm();
      if (view === 'success') this.renderSuccess();
      this._instant = false;

      if (animate) {
        const toHeight = card.getBoundingClientRect().height;
        if (card._anim) card._anim.cancel();
        card.style.overflow = 'hidden';
        card._anim = card.animate([{ height: `${fromHeight}px` }, { height: `${toHeight}px` }], { duration: 640, easing: EASE });
        card._anim.finished.then(() => (card.style.overflow = '')).catch(() => {});
        rise($(`#rsvp [data-view="${view}"]`), { delay: 140, distance: 16, duration: 720 });
      }

      if (focus) {
        const el = $(`#rsvp [data-view="${view}"]`);
        el.focus({ preventScroll: true });
        $('#rsvp .rsvp-card').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    },

    // Called after a language change: rebuild everything that has dynamic text.
    renderLanguage() {
      if (!this.form) return;
      if (this.view === 'form') this.renderForm();
      if (this.view === 'success') this.renderSuccess();
      $$('.field__error:not([hidden])', this.form).forEach((el) => {
        if (el.dataset.key) el.textContent = t(el.dataset.key);
      });
    },

    renderForm() {
      const remaining = this.remaining();
      state.count = Math.min(Math.max(1, state.count), Math.max(1, remaining));

      $('#seats-left').textContent = t('rsvp.seats_left', { n: remaining });
      $('#seats-left').hidden = state.editing;
      $('#editing-note').hidden = !state.editing;
      $('#cancel-edit').hidden = !state.editing;
      $('#rsvp-submit .btn__label').textContent = t(state.editing ? 'rsvp.save' : 'rsvp.submit');

      const yes = state.attending === 'yes';
      this.reveal($('#count-field'), yes);
      this.reveal($('#diet-field'), yes);
      this.reveal($('#message-field'), !!state.attending);

      const countEl = $('#count');
      if (countEl.textContent !== String(state.count) && this._ready && !this._instant) {
        countEl.animate(
          [
            { transform: 'scale(0.6)', opacity: 0.2 },
            { transform: 'scale(1)', opacity: 1 },
          ],
          { duration: 420, easing: EASE }
        );
      }
      countEl.textContent = String(state.count);
      $('#count-hint').textContent = t('rsvp.count_hint', { n: remaining });
      $('[data-step="-1"]', this.form).disabled = state.count <= 1;
      $('[data-step="1"]', this.form).disabled = state.count >= remaining;

      this.renderGuests();
    },

    captureGuests() {
      $$('#guests .guest:not(.is-leaving)').forEach((node, i) => {
        state.names[i] = $('input[type="text"]', node).value;
        const child = $('input[type="checkbox"]', node);
        if (child) state.children[i] = child.checked;
      });
    },

    renderGuests() {
      this.captureGuests();
      const wrap = $('#guests');
      if (!state.attending) {
        wrap.hidden = true;
        wrap.replaceChildren();
        return;
      }
      // If the whole list is just appearing, slide the list once instead of each box.
      const wrapAppearing = wrap.hidden;
      const animateBoxes = this._ready && !this._instant && !wrapAppearing;
      const yes = state.attending === 'yes';
      const total = yes ? state.count : 1;
      const existing = $$('.guest:not(.is-leaving)', wrap);
      const tpl = $('#tpl-guest');
      const nodes = [];

      for (let i = 0; i < total; i++) {
        // Reuse existing nodes so typed text and focus are kept.
        const reuse = existing[i] && existing[i].dataset.mode === state.attending;
        const node = reuse ? existing[i] : tpl.content.firstElementChild.cloneNode(true);
        node.dataset.mode = state.attending;
        const id = `guest-name-${i}`;
        const label = $('.field__label', node);
        const input = $('input[type="text"]', node);
        const error = $('.field__error', node);
        const check = $('.check', node);

        label.htmlFor = id;
        label.textContent = yes ? t('rsvp.guest_label', { n: i + 1 }) : t('rsvp.name_label');
        input.id = id;
        input.name = `name_${i}`;
        input.placeholder = t('rsvp.name_ph');
        input.autocomplete = i === 0 ? 'name' : 'off';
        if (node !== existing[i]) input.value = state.names[i] || '';
        error.id = `${id}-error`;
        input.setAttribute('aria-describedby', error.id);
        if (error.dataset.key && !error.hidden) error.textContent = t(error.dataset.key);

        if (yes) {
          const box = $('input', check);
          box.id = `guest-child-${i}`;
          box.name = `child_${i}`;
          if (node !== existing[i]) box.checked = !!state.children[i];
          $('span', check).textContent = t('rsvp.child_label');
          check.hidden = false;
        } else {
          check.hidden = true;
        }
        nodes.push(node);
      }
      // Only touch the DOM where something changed, so existing fields keep focus.
      existing.forEach((node) => {
        if (nodes.includes(node)) return;
        if (!animateBoxes) return node.remove();
        node.classList.add('is-leaving');
        $$('input', node).forEach((i) => (i.tabIndex = -1));
        slide(node, false, { duration: 420 }).then(() => node.remove());
      });
      nodes.forEach((node) => {
        if (node.parentNode === wrap) return;
        wrap.append(node);
        if (animateBoxes) {
          node.hidden = true;
          slide(node, true);
        }
      });
      this.reveal(wrap, true);
    },

    setAttending(value) {
      this.captureGuests();
      state.attending = value;
      this.setGroupError(false);
      this.renderForm();
    },

    setCount(n) {
      const next = Math.min(Math.max(1, n), Math.max(1, this.remaining()));
      if (next === state.count) return;
      this.captureGuests();
      state.count = next;
      this.renderForm();
      if (next > (this._lastCount || 1)) {
        const inputs = $$('#guests .guest:not(.is-leaving) input[type="text"]');
        // Don't steal focus from the stepper; just make sure the new field is visible.
        inputs[inputs.length - 1]?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
      }
      this._lastCount = next;
    },

    /* Validation */

    setGroupError(on) {
      const err = $('#err-attending');
      $('#attending-group').setAttribute('aria-invalid', String(on));
      const wasHidden = err.hidden;
      err.hidden = !on;
      err.dataset.key = on ? 'rsvp.err_attending' : '';
      err.textContent = on ? t('rsvp.err_attending') : '';
      if (on) {
        if (wasHidden) rise(err, { distance: 4, duration: 400 });
        nudge($('#attending-group'));
      }
    },

    setFieldError(input, key) {
      const err = document.getElementById(input.getAttribute('aria-describedby'));
      input.setAttribute('aria-invalid', 'true');
      err.dataset.key = key;
      err.textContent = t(key);
      if (err.hidden) rise(err, { distance: 4, duration: 400 });
      err.hidden = false;
      nudge(input);
    },

    clearFieldError(input) {
      if (input.getAttribute('aria-invalid') !== 'true') return;
      const err = document.getElementById(input.getAttribute('aria-describedby'));
      input.removeAttribute('aria-invalid');
      err.hidden = true;
      err.dataset.key = '';
    },

    validate() {
      let firstInvalid = null;
      if (!state.attending) {
        this.setGroupError(true);
        firstInvalid = $('input[name="attending"]', this.form);
      }
      $$('#guests .guest:not(.is-leaving) input[type="text"]').forEach((input) => {
        this.clearFieldError(input);
        if (input.value.trim().length < 2) {
          this.setFieldError(input, 'rsvp.err_name');
          firstInvalid = firstInvalid || input;
        }
      });
      if (firstInvalid) {
        firstInvalid.focus();
        firstInvalid.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        return false;
      }
      return true;
    },

    payload() {
      this.captureGuests();
      const yes = state.attending === 'yes';
      const total = yes ? state.count : 1;
      return {
        invite_token: state.invite.token,
        attending: yes,
        guest_count: total,
        names: state.names.slice(0, total).map((s) => s.trim().replace(/\s+/g, ' ')),
        children: yes ? state.children.slice(0, total).map(Boolean) : [],
        diet: yes ? $$('input[name="diet"]:checked', this.form).map((c) => c.value) : [],
        dietary_notes: yes ? $('#diet-notes').value.trim() : '',
        message: $('#message').value.trim(),
        language: state.lang,
        edit_code: state.editing && state.saved ? state.saved.edit_code : undefined,
      };
    },

    setBusy(busy) {
      const btn = $('#rsvp-submit');
      btn.disabled = busy;
      btn.classList.toggle('is-loading', busy);
      btn.setAttribute('aria-busy', String(busy));
      $('.btn__label', btn).textContent = busy ? t('rsvp.sending') : t(state.editing ? 'rsvp.save' : 'rsvp.submit');
    },

    async submit(e) {
      e.preventDefault();
      if (this.form.dataset.busy === '1') return; // guard against double submit
      $('#form-error').hidden = true;
      if (!this.validate()) return;

      this.form.dataset.busy = '1';
      this.setBusy(true);
      try {
        const data = this.payload();
        const result = state.editing ? await API.updateRsvp(data) : await API.createRsvp(data);
        state.invite = result.invite;
        state.saved = result.rsvp;
        state.editing = false;
        this.show('success', { focus: true });
      } catch (err) {
        console.error(err);
        const box = $('#form-error');
        box.textContent = t(err && err.code === 'seats_full' ? 'rsvp.err_full' : 'rsvp.err_generic');
        box.hidden = false;
        rise(box, { distance: 6, duration: 450 });
        if (err && err.code === 'seats_full') state.invite = API.getInvite();
      } finally {
        this.form.dataset.busy = '0';
        this.setBusy(false);
      }
    },

    renderSuccess() {
      const r = state.saved;
      if (!r) return;
      const mark = $('#success-mark');
      mark.replaceWith(mark.cloneNode(true)); // restart the draw animation

      $('#success-title').textContent = t(r.attending ? 'rsvp.success_title_yes' : 'rsvp.success_title_no');
      $('#success-text').textContent = t(r.attending ? 'rsvp.success_text_yes' : 'rsvp.success_text_no');
      $('#edit-code').textContent = r.edit_code;

      const rows = [];
      const row = (label, value) => rows.push(h('div', {}, h('dt', { text: label }), h('dd', { text: value })));
      if (r.attending) {
        const kids = r.children.filter(Boolean).length;
        row(t('rsvp.summary_count'), kids ? `${t('rsvp.people', { n: r.guest_count })} · ${t('rsvp.children', { n: kids })}` : t('rsvp.people', { n: r.guest_count }));
      } else {
        row(t('rsvp.summary_answer'), t('rsvp.no'));
      }
      row(t('rsvp.summary_names'), r.names.join(', '));
      const diet = [...r.diet.map((d) => t(`rsvp.diet.${d}`)), r.dietary_notes].filter(Boolean).join(' · ');
      if (diet) row(t('rsvp.summary_diet'), diet);
      if (r.message) row(t('rsvp.summary_message'), r.message);
      $('#summary').replaceChildren(...rows);
    },

    startEdit(reply) {
      if (!reply) return;
      state.editing = true;
      state.attending = reply.attending ? 'yes' : 'no';
      state.count = reply.attending ? reply.guest_count : 1;
      state.names = [...reply.names];
      state.children = [...(reply.children || [])];
      $$('#guests .guest').forEach((n) => n.remove()); // rebuild from saved values
      $$('input[name="attending"]', this.form).forEach((r) => (r.checked = r.value === state.attending));
      $$('input[name="diet"]', this.form).forEach((c) => (c.checked = reply.diet.includes(c.value)));
      $('#diet-notes').value = reply.dietary_notes || '';
      $('#message').value = reply.message || '';
      this.show('form', { focus: true });
    },

    async openByCode(e) {
      e.preventDefault();
      const formEl = e.currentTarget;
      const input = $('input', formEl);
      const err = $('.field__error', formEl);
      const btn = $('button', formEl);
      err.hidden = true;
      input.removeAttribute('aria-invalid');
      btn.disabled = true;
      try {
        const reply = await API.findByEditCode(input.value);
        if (!reply) {
          input.setAttribute('aria-invalid', 'true');
          err.textContent = t('rsvp.err_code');
          err.hidden = false;
          return;
        }
        state.saved = reply;
        input.value = '';
        this.startEdit(reply);
      } finally {
        btn.disabled = false;
      }
    },

    resetForm() {
      this.form.reset();
      Object.assign(state, { attending: null, count: 1, names: [], children: [], saved: null, editing: false });
      this._lastCount = 1;
      this.setGroupError(false);
      $('#form-error').hidden = true;
      $('#guests').replaceChildren();
      $('#guests').hidden = true;
    },
  };

  /* ------------------------------------------------------------------ */
  /* Prototype controls                                                 */
  /* ------------------------------------------------------------------ */

  function initDemo() {
    const root = $('#demo');
    if (!root) return;
    if (new URLSearchParams(location.search).get('demo') === '0') {
      root.remove();
      return;
    }
    const toggle = $('.demo__toggle', root);
    const menu = $('#demo-menu');
    const setOpen = (open) => {
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', () => setOpen(menu.hidden));
    document.addEventListener('click', (e) => {
      if (!root.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });

    $$('[data-demo]', root).forEach((btn) =>
      btn.addEventListener('click', () => {
        const mode = btn.dataset.demo;
        setOpen(false);
        if (mode === 'cover') return cover.show();
        $$('[data-demo]', root).forEach((b) => b.setAttribute('aria-current', String(b === btn)));
        API.reset();
        if (mode === 'full') API.fillInvite();
        state.invite = API.getInvite();
        state.closedOverride = mode === 'closed';
        rsvp.resetForm();
        rsvp.decideView();
        $('#rsvp').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
      })
    );
  }

  /* ------------------------------------------------------------------ */
  /* Start                                                              */
  /* ------------------------------------------------------------------ */

  function start() {
    cover.init();
    initStaticActions();
    initLangThumbs();
    initFaq();
    initScrollUi();
    rsvp.init();
    initDemo();
    observeReveal();
    tickCountdown();
    setInterval(tickCountdown, 30000);
    setLang(initialLang());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

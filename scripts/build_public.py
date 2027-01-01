"""Build the public copy of the save-the-date page into dist/, ready to upload.

    python3 scripts/build_public.py

What it changes compared with prototype/savethedate.html:
  - the page is dist/index.html, so it opens at the domain itself;
  - the "Demo" menu is removed;
  - search engines are asked not to list the site (only people with the link);
  - the fonts no longer hold the page back where Google is blocked (China):
    if they can't load, the page shows straight away with similar fonts;
  - the contact cards use the real phone numbers from deploy/private.json.
    That file is never committed (the repository is public). Without it the
    contact section is left out, so no made-up numbers go online. Its shape:
        {"contacts": [{"key": "bride", "nameKey": "couple.a", "phone": "+36...", "wechat": "..."},
                      {"key": "groom", "nameKey": "couple.b", "phone": "+36...", "wechat": "..."}]}
    Instead of "phone" a contact may have "whatsapp": their own WhatsApp link
    (e.g. "https://wa.me/qr/..." from WhatsApp > Share profile); the button then
    opens that, without the typed greeting a phone number allows.
    "wechat" (the WeChat ID) is optional: with it, the Chinese page's buttons
    copy the ID and open WeChat; without it they open WhatsApp as in the
    other languages.

Upload: Cloudflare → Workers & Pages → the project → Create deployment → drop
the dist folder. dist/ is ignored by git.
"""
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist'
DOMAIN = 'https://barbiadamwedding.com'
PRIVATE = ROOT / 'deploy' / 'private.json'

CSS = ['tokens.css', 'site.css', 'watercolor.css', 'savethedate.css']
JS = ['site.js', 'sparkle.js', 'petals.js', 'watercolor.js', 'doves.js']


def cut(text, start, end):
    """Remove the block from `start` to the end of `end` (both must be there once)."""
    i = text.index(start)
    j = text.index(end, i) + len(end)
    assert text.count(start) == 1, start
    return text[:i] + text[j:]


def static_refs(html):
    """Every static/... path the page names in src, srcset or href."""
    paths = set()
    for attr, value in re.findall(r'\b(src|srcset|href)="([^"]*)"', html):
        parts = [u.strip().split()[0] for u in value.split(',') if u.strip()] if attr == 'srcset' else [value]
        paths.update(u.split('?')[0].split('#')[0] for u in parts if u.startswith('static/'))
    return sorted(paths)


def main():
    contacts = []
    if PRIVATE.exists():
        contacts = json.loads(PRIVATE.read_text(encoding='utf-8')).get('contacts', [])

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / 'static' / 'css').mkdir(parents=True)
    (OUT / 'static' / 'js').mkdir(parents=True)
    (OUT / 'static' / 'img').mkdir(parents=True)

    # --- the page -----------------------------------------------------------
    html = (ROOT / 'prototype' / 'savethedate.html').read_text(encoding='utf-8')
    html = cut(html, '  <!-- Prototype only: switch between states for review -->', '  </div>\n  </div>\n')
    if not contacts:
        html = cut(html, '    <!-- ============ Contact ============ -->', '    </section>\n')
        html = html.replace('      <a href="#contact" data-i18n="contact.eyebrow">Kapcsolat</a>\n', '')
    html = html.replace('<script src="mock.js"></script>', '<script src="config.js"></script>')
    html = html.replace('../static/', 'static/')
    # fonts: don't block the first paint on Google (blocked in China)
    html, n = re.subn(
        r'<link rel="stylesheet" href="(https://fonts\.googleapis\.com/[^"]+)">',
        lambda m: f'<link rel="stylesheet" href="{m.group(1)}" media="print" onload="this.media=&quot;all&quot;">', html)
    assert n >= 1, 'font link not found'
    if 'name="robots"' not in html:
        html = html.replace(
            '<meta name="viewport"',
            '<meta name="robots" content="noindex, nofollow">\n  <meta name="viewport"', 1)
    html = html.replace(
        '<meta property="og:type" content="website">',
        f'<meta property="og:type" content="website">\n  <meta property="og:url" content="{DOMAIN}/">', 1)
    assert 'mock.js' not in html and '../' not in html and 'id="demo"' not in html
    (OUT / 'index.html').write_text(html, encoding='utf-8')

    # --- settings: the prototype's, with the real domain and contacts --------
    mock = (ROOT / 'prototype' / 'mock.js').read_text(encoding='utf-8')
    mock = cut(mock, '// Admin dashboard sample data', '\n};\n')      # not needed here
    override = {'localesPath': 'locales', 'siteUrl': DOMAIN, 'contacts': contacts}
    mock += f'\n// Public build: real domain and contacts (scripts/build_public.py)\n' \
            f'Object.assign(window.WEDDING_CONFIG, {json.dumps(override, ensure_ascii=False)});\n'
    (OUT / 'config.js').write_text(mock, encoding='utf-8')

    # --- files the page uses ---------------------------------------------------
    for f in CSS:
        shutil.copy2(ROOT / 'static' / 'css' / f, OUT / 'static' / 'css' / f)
    for f in JS:
        # paths in the scripts are relative to the page: prototype/ pages say
        # ../static/, the built index.html sits next to static/. Left as
        # ../static/ they only work when the site is at the very top of the
        # domain, and the flower pictures go missing anywhere else (a preview).
        js = (ROOT / 'static' / 'js' / f).read_text(encoding='utf-8')
        (OUT / 'static' / 'js' / f).write_text(js.replace("'../static/", "'static/"), encoding='utf-8')
    shutil.copytree(ROOT / 'static' / 'img' / 'wc', OUT / 'static' / 'img' / 'wc')
    # any other picture the page names directly in static/img (favicon, church ...)
    for path in static_refs(html):
        src = ROOT / path
        if path.startswith('static/img/') and src.is_file() and not (OUT / path).exists():
            (OUT / path).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, OUT / path)
    shutil.copytree(ROOT / 'locales', OUT / 'locales')

    missing = [p for p in static_refs(html) if not (OUT / p).is_file()]
    assert not missing, f'index.html uses files that are not in dist/: {missing}'

    # --- for search engines and for Cloudflare ----------------------------------
    (OUT / 'robots.txt').write_text('User-agent: *\nDisallow: /\n', encoding='utf-8')
    (OUT / '_headers').write_text(
        '/*\n'
        '  X-Robots-Tag: noindex, nofollow\n'
        '  Referrer-Policy: strict-origin-when-cross-origin\n'
        '  X-Content-Type-Options: nosniff\n'
        '/static/img/*\n'
        '  Cache-Control: public, max-age=604800\n',
        encoding='utf-8')

    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    files = sum(1 for p in OUT.rglob('*') if p.is_file())
    print(f'dist/ ready: {files} files, {size / 1e6:.1f} MB, '
          f'contacts: {len(contacts) if contacts else "left out (no deploy/private.json)"}')


if __name__ == '__main__':
    main()

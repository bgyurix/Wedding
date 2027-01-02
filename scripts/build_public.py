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

Every local file the page uses is named with ?v=<hash of its bytes> (in
index.html, and for the pictures and translations the scripts load while the
page runs, through a small map of versions written into index.html). So a
browser never mixes an old cached picture with a newer script or the reverse
(that showed the painted birds twice, or a hole where a bird had been): a file
whose content changed gets a new address. index.html itself is always checked
with the server again (_headers), the versioned files are kept for a long time.

Upload: Cloudflare → Workers & Pages → the project → Create deployment → drop
the dist folder. dist/ is ignored by git.
"""
import hashlib
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'dist'
DOMAIN = 'https://barbiadamwedding.com'
PRIVATE = ROOT / 'deploy' / 'private.json'

# While the page runs the scripts load more files: watercolor.js the flower
# pictures (IMG + name + '.webp'), site.js the translations. In the copies in
# dist/ these addresses get their ?v=<hash> from window.ASSET_V (index.html).
ASSET_V_JS = "((u) => { const h = (window.ASSET_V || {})[u]; return h ? u + '?v=' + h : u; })"


def _version_watercolor(js):
    js, n = re.subn(r"(\.src = )(IMG \+ [^;\n]+);", lambda m: f'{m.group(1)}{ASSET_V_JS}({m.group(2)});', js)
    assert n >= 3 and not re.search(r'\.src = IMG', js), f'watercolor.js: picture addresses not found ({n})'
    assert "const IMG = 'static/img/wc/';" in js, 'watercolor.js: IMG path changed'
    return js


def _version_site(js):
    old = 'fetch(`${CFG.localesPath}/${lang}.json`)'
    assert js.count(old) == 1, 'site.js: the translations fetch changed'
    return js.replace(old, f'fetch({ASSET_V_JS}(`${{CFG.localesPath}}/${{lang}}.json`))')


RUNTIME_VERSIONS = {'watercolor.js': _version_watercolor, 'site.js': _version_site}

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


def file_version(path):
    """Short hash of a file's bytes: changes whenever its content does."""
    return hashlib.sha256(path.read_bytes()).hexdigest()[:10]


def versioned(url, versions):
    """url with ?v=<hash> when it names a file of the build."""
    path = url.split('?')[0].split('#')[0]
    if path not in versions:
        return url
    assert '?' not in url, f'{url} already has a query'
    return f'{path}?v={versions[path]}' + (url[len(path):] if '#' in url else '')


def version_html(html, versions):
    """Add ?v=<hash> to every local file named in src, srcset or href."""
    def attr(m):
        name, value = m.group(1), m.group(2)
        if name == 'srcset':
            parts = []
            for item in value.split(','):
                bits = item.strip().split()
                if bits:
                    bits[0] = versioned(bits[0], versions)
                parts.append(' '.join(bits))
            value = ', '.join(parts)
        else:
            value = versioned(value, versions)
        return f'{name}="{value}"'
    return re.sub(r'\b(src|srcset|href)="([^"]*)"', attr, html)


def local_refs(html):
    """Every local file the page names in src, srcset or href, as written (with its query)."""
    urls = []
    for attr, value in re.findall(r'\b(src|srcset|href)="([^"]*)"', html):
        parts = [u.strip().split()[0] for u in value.split(',') if u.strip()] if attr == 'srcset' else [value]
        urls += [u for u in parts if not re.match(r'[a-z]+:|//|#', u)]
    return urls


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
        js = js.replace("'../static/", "'static/")
        js = RUNTIME_VERSIONS.get(f, lambda t: t)(js)
        (OUT / 'static' / 'js' / f).write_text(js, encoding='utf-8')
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

    # --- versions: ?v=<hash> on every local file ---------------------------------
    # config.js and the scripts are written above, so their hashes are of the
    # bytes that are served. The scripts read the versions of what they load
    # while the page runs (flower pictures, translations) from window.ASSET_V,
    # written into index.html, so the scripts themselves don't change with them.
    versions = {p.relative_to(OUT).as_posix(): file_version(p)
                for p in sorted(OUT.rglob('*')) if p.is_file()}
    runtime = {k: v for k, v in versions.items()
               if k.startswith('static/img/wc/') or k.startswith('locales/')}
    html = version_html(html, versions)
    tag = '<script src="config.js?v='
    assert html.count(tag) == 1, 'config.js script not found'
    html = html.replace(tag, '<script>window.ASSET_V = '
                        + json.dumps(runtime, sort_keys=True, separators=(',', ':'))
                        + ';</script>\n  ' + tag, 1)
    unversioned = [u for u in local_refs(html) if '?v=' not in u]
    assert not unversioned, f'index.html names files without a version: {unversioned}'
    for u in local_refs(html):
        path, v = u.split('?v=')
        assert versions.get(path) == v, f'{u}: no such file, or wrong version'
    for k in runtime:
        assert (OUT / k).is_file(), k
    (OUT / 'index.html').write_text(html, encoding='utf-8')

    # --- for search engines and for Cloudflare ----------------------------------
    (OUT / 'robots.txt').write_text('User-agent: *\nDisallow: /\n', encoding='utf-8')
    (OUT / '_headers').write_text(
        '/*\n'
        '  X-Robots-Tag: noindex, nofollow\n'
        '  Referrer-Policy: strict-origin-when-cross-origin\n'
        '  X-Content-Type-Options: nosniff\n'
        # the page: always asked of the server again, so it names the newest files
        '/\n'
        '  Cache-Control: no-cache\n'
        '/index.html\n'
        '  Cache-Control: no-cache\n'
        # everything else is named with ?v=<hash of its content> (see above):
        # a new content is a new address, so these can be kept for long
        '/static/*\n'
        '  Cache-Control: public, max-age=31536000, immutable\n'
        '/locales/*\n'
        '  Cache-Control: public, max-age=31536000, immutable\n'
        '/config.js\n'
        '  Cache-Control: public, max-age=31536000, immutable\n',
        encoding='utf-8')

    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    files = sum(1 for p in OUT.rglob('*') if p.is_file())
    print(f'dist/ ready: {files} files, {size / 1e6:.1f} MB, '
          f'contacts: {len(contacts) if contacts else "left out (no deploy/private.json)"}')


if __name__ == '__main__':
    main()

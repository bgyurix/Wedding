"""Check a page in a real browser at phone, tablet and desktop widths.

    python3 -I scripts/qa_pages.py                         # dist/index.html (run build_public.py first)
    python3 -I scripts/qa_pages.py --root . --page prototype/savethedate.html
    python3 -I scripts/qa_pages.py --root . --page prototype/index.html

It serves the folder on localhost (only requests to localhost are let through;
Google Fonts and other outside requests are blocked, as if offline/in China),
and for each width loads the page, opens the cover if there is one, scrolls
down step by step to the bottom and back up, waits for the animations, and
reports:
  - JavaScript errors (uncaught errors and console.error);
  - failed requests (404 and other errors on local files);
  - sideways scrolling (the page wider than the screen);
  - painted sprays (.wc img) whose picture did not load;
  - for dist/: local files requested without ?v=<hash> (they could be mixed
    up with an older copy in a browser's cache).
A strip of screenshots per width goes to --out (default /home/claude/work/qa).
Exits with 1 if anything was found. Needs: pip install playwright (chromium).
"""
import argparse
import functools
import http.server
import sys
import threading
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent

# width, height, phone?
SIZES = [(360, 640, True), (375, 667, True), (390, 844, True), (430, 932, True),
         (768, 1024, True), (1024, 900, False), (1280, 900, False),
         (1440, 900, False), (1920, 900, False)]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


def serve(folder):
    handler = functools.partial(Quiet, directory=str(folder))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def strip(shots, path):
    """Screenshots side by side, scaled to one height."""
    from PIL import Image
    imgs = [Image.open(s) for s in shots]
    h = min(600, max(i.height for i in imgs))
    imgs = [i.resize((max(1, round(i.width * h / i.height)), h)) for i in imgs]
    out = Image.new('RGB', (sum(i.width for i in imgs) + 8 * (len(imgs) - 1), h), 'white')
    x = 0
    for i in imgs:
        out.paste(i, (x, 0))
        x += i.width + 8
    out.save(path)
    for s in shots:
        Path(s).unlink()


WC_STATE = '''() => [...document.querySelectorAll('.wc img')].map((i) => ({
  src: i.getAttribute('src'), complete: i.complete, w: i.naturalWidth,
  shown: i.getBoundingClientRect().width > 0 }))'''


def check(browser, base, page_path, width, height, phone, out, versioned, frames, label):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              device_scale_factor=2 if phone else 1,
                              is_mobile=phone, has_touch=phone)
    page = ctx.new_page()
    errors, failed, unversioned, blocked = [], [], [], set()
    host = urlparse(base).netloc

    def route(r):
        u = urlparse(r.request.url)
        if u.scheme in ('data', 'blob') or u.netloc == host:
            return r.continue_()
        blocked.add(u.netloc)
        return r.abort()
    page.route('**/*', route)
    page.on('pageerror', lambda e: errors.append(f'uncaught: {e}'))
    def on_console(m):
        if m.type != 'error':
            return
        where = (m.location or {}).get('url', '')
        if m.text.startswith('Failed to load resource') and (urlparse(where).netloc != host or where.startswith(base)):
            return      # outside requests we blocked; local failures are reported from the responses
        errors.append(f'console: {m.text} ({where})')
    page.on('console', on_console)

    def on_response(resp):
        u = urlparse(resp.url)
        if u.netloc != host:
            return
        if resp.status >= 400:
            failed.append(f'{resp.status} {u.path}')
        path = u.path.lstrip('/')
        if versioned and resp.request.resource_type != 'document' and 'v=' not in u.query \
                and path not in ('favicon.ico',):
            unversioned.append(u.path)
    page.on('response', on_response)
    page.on('requestfailed', lambda r: urlparse(r.url).netloc == host
            and failed.append(f'failed {urlparse(r.url).path} ({r.failure})'))

    page.goto(f'{base}/{page_path}', wait_until='load')
    page.wait_for_timeout(1500)
    if page.locator('#cover-open').is_visible():
        page.click('#cover-open')
        page.wait_for_timeout(1500)

    shots, overflow = [], []
    total = page.evaluate('document.documentElement.scrollHeight')
    snap_every = max(1, int(total / height / max(1, frames - 1)) or 1)
    y, step, n = 0, int(height * 0.6), 0

    def measure(where):
        sw = page.evaluate('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)')
        if sw > width:
            overflow.append(f'{sw}px wide at {where}')

    while True:
        page.evaluate(f'window.scrollTo({{top: {y}, behavior: "instant"}})')
        page.wait_for_timeout(350)
        measure(f'y={y}')
        if n % snap_every == 0:
            s = out / f'_tmp_{width}_{n}.png'
            page.screenshot(path=str(s))
            shots.append(s)
        n += 1
        total = page.evaluate('document.documentElement.scrollHeight')
        if y + height >= total:
            break
        y += step
    page.wait_for_timeout(3500)            # let the last flowers finish growing
    s = out / f'_tmp_{width}_end.png'
    page.screenshot(path=str(s))
    shots.append(s)
    while y > 0:
        y = max(0, y - step)
        page.evaluate(f'window.scrollTo({{top: {y}, behavior: "instant"}})')
        page.wait_for_timeout(150)
    page.wait_for_timeout(2500)
    measure('top, after scrolling back')
    s = out / f'_tmp_{width}_top.png'
    page.screenshot(path=str(s))
    shots.append(s)

    imgs = page.evaluate(WC_STATE)
    broken = sorted({i['src'] for i in imgs if not (i['complete'] and i['w'] > 0)})
    name = label
    strip(shots, out / f'{name}-{width}.png')
    ctx.close()
    return {
        'width': width, 'height': height, 'errors': errors, 'failed': sorted(set(failed)),
        'overflow': overflow[:3], 'wc': len(imgs), 'wc_broken': broken,
        'unversioned': sorted(set(unversioned)), 'blocked': sorted(blocked),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default=str(ROOT / 'dist'), help='folder to serve (default dist/)')
    ap.add_argument('--page', default='index.html', help='page inside the folder')
    ap.add_argument('--out', default='/home/claude/work/qa', help='where the screenshot strips go')
    ap.add_argument('--widths', default='', help='comma-separated subset, e.g. 375,1440')
    ap.add_argument('--frames', type=int, default=8, help='about how many screenshots per strip')
    args = ap.parse_args()

    root = Path(args.root).resolve()
    if not (root / args.page).is_file():
        sys.exit(f'{root / args.page} not found (for dist/, run scripts/build_public.py first)')
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    versioned = (root / '_headers').is_file()           # a build from build_public.py
    sizes = SIZES
    if args.widths:
        want = {int(w) for w in args.widths.split(',')}
        sizes = [s for s in SIZES if s[0] in want]

    # dist-index, wt-cache-prototype-savethedate ...
    label = '-'.join([root.name] + list(Path(args.page).with_suffix('').parts))
    httpd = serve(root)
    base = f'http://127.0.0.1:{httpd.server_address[1]}'
    bad = False
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w, h, phone in sizes:
            r = check(browser, base, args.page, w, h, phone, out, versioned, args.frames, label)
            problems = [k for k in ('errors', 'failed', 'overflow', 'wc_broken', 'unversioned') if r[k]]
            bad |= bool(problems)
            print(f"{w:>5}x{h:<4} {'OK ' if not problems else 'BAD'}  sprays: {r['wc']} imgs"
                  f"{', blocked: ' + ' '.join(r['blocked']) if r['blocked'] else ''}")
            for k in problems:
                for line in r[k]:
                    print(f'        {k}: {line}')
        browser.close()
    httpd.shutdown()
    print(f'screenshots: {out}/{label}-<width>.png')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()

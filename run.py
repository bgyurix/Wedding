"""Run the wedding site prototype locally.

In PyCharm: open this file and press the green ▶ (or pick "Prototype" in the
Run menu at the top right). From a terminal:  python3 run.py

It serves this folder, opens the save-the-date page in your browser (the
painted cherry tree first, then scroll down), lists the other pages, and tells the
browser not to cache files, so every refresh shows your latest changes.
Stop it with the red ■ in PyCharm, or Ctrl+C in a terminal.

Options:
  --port 8000      use a specific port (default: first free one from 8000)
  --no-browser     don't open the browser automatically
"""

from __future__ import annotations

import argparse
import errno
import functools
import socket
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
# The first page is the one that opens in the browser.
PAGES = {
    "Save the date": "/prototype/savethedate.html",
    "Invitation": "/prototype/index.html",
    "Opening": "/prototype/opening.html",
    "Admin": "/prototype/admin.html",
}
HOME = next(iter(PAGES.values()))


class DevHandler(SimpleHTTPRequestHandler):
    """Serves files from ROOT with caching switched off."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def _redirect_home(self) -> bool:
        # Visiting the bare address goes straight to the first page.
        if self.path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", HOME)
            self.end_headers()
            return True
        return False

    def do_GET(self) -> None:
        if not self._redirect_home():
            super().do_GET()

    def do_HEAD(self) -> None:
        if not self._redirect_home():
            super().do_HEAD()

    def log_message(self, fmt: str, *args) -> None:
        # Only show errors (4xx/5xx), not every file request.
        status = str(args[1]) if len(args) > 1 else ""
        if status.startswith(("4", "5")):
            sys.stderr.write(f"  ! {self.command} {self.path} → {status}\n")


def find_free_port(start: int, attempts: int = 20) -> int:
    for port in range(start, start + attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            # Same option the server uses, so a port freed a moment ago counts as free.
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind((HOST, port))
                return port
            except OSError:
                continue
    raise SystemExit(f"No free port found between {start} and {start + attempts - 1}.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the wedding site prototype.")
    parser.add_argument("--port", type=int, help="port to use (default: first free from 8000)")
    parser.add_argument("--no-browser", action="store_true", help="don't open the browser")
    args = parser.parse_args()

    port = args.port or find_free_port(8000)
    handler = functools.partial(DevHandler, directory=str(ROOT))

    try:
        server = ThreadingHTTPServer((HOST, port), handler)
    except OSError as exc:
        if exc.errno == errno.EADDRINUSE:
            raise SystemExit(f"Port {port} is already in use. Try: python3 run.py --port {port + 1}")
        raise

    base = f"http://localhost:{port}"
    print("\n  Wedding site prototype is running\n")
    for name, path in PAGES.items():
        print(f"  {name:<14} {base}{path}")
    print("\n  Stop: red ■ in PyCharm, or Ctrl+C\n", flush=True)

    if not args.no_browser:
        threading.Timer(0.6, webbrowser.open, args=(base + HOME,)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

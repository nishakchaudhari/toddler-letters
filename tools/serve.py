#!/usr/bin/env python3
"""
Play Letter Doodles on a phone or iPad, served from this computer over your home Wi-Fi.

Double-click "Start Letter Doodles" (Mac: .command, Windows: .bat), or run:

    python3 tools/serve.py

A page with a QR code opens on this computer. Point the phone or iPad camera at it, tap the
link, and the game opens in the browser. Nothing goes to the internet: the files go straight
from this computer to the tablet. Keep this window open while playing; close it to stop.
Needs only Python 3 (no packages).
"""
import functools
import http.server
import os
import socket
import sys
import urllib.parse
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def lan_ip():
    """This computer's address on the home network (no data is sent anywhere)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # always hand the tablet the latest files, e.g. after the voice was regenerated
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass  # keep the window quiet


def main():
    handler = functools.partial(Handler, directory=ROOT)
    server = None
    for port in range(8000, 8020):
        try:
            server = http.server.ThreadingHTTPServer(("0.0.0.0", port), handler)
            break
        except OSError:
            continue
    if not server:
        sys.exit("Could not find a free port between 8000 and 8019.")

    url = f"http://{lan_ip()}:{port}/"
    line = "=" * 60
    print(f"\n{line}\n  Letter Doodles is running.\n\n  On the phone or iPad (same Wi-Fi), open:\n\n      {url}\n")
    print("  ...or scan the QR code in the page that just opened.")
    print(f"  Keep this window open while playing. Close it (or press Ctrl+C) to stop.\n{line}\n")
    if "--no-browser" not in sys.argv:
        webbrowser.open(f"http://localhost:{port}/tools/connect.html?url=" + urllib.parse.quote(url, safe=""))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")


if __name__ == "__main__":
    main()

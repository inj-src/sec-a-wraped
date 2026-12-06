"""Serve site/dist on 127.0.0.1:8766 with revalidation headers.

The plain `python -m http.server` sends no Cache-Control, so browsers kept an old
index.html (and with it an old bundle) after every rebuild. `no-cache` still lets
them reuse files, but only after checking they haven't changed.
"""
import functools
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Hashed bundles never change under the same name; everything else must be re-checked.
        if "/assets/" in self.path:
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=DIST)).serve_forever()

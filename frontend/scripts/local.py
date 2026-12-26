#!/usr/bin/env python3
"""Lance l'application TradeTrack en local sur un seul port."""

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DIST = ROOT / "dist"

if not (DIST / "index.html").is_file():
    print("Lancez d'abord : npm run build")
    sys.exit(1)

sys.path.insert(0, str(ROOT / "api"))

from index import handler


class Local(handler, SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/api/"):
            handler.do_GET(self)
        else:
            SimpleHTTPRequestHandler.do_GET(self)


def main():
    serveur = ThreadingHTTPServer(
        ("127.0.0.1", 5180),
        partial(Local, directory=str(DIST)),
    )
    print("TradeTrack : http://localhost:5180")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        serveur.server_close()


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
# Local preview with the same addresses as the live site:  python3 dev.py  → http://localhost:8080
import http.server, re
PAGES = {"/": "/home.html"}
BOOK = re.compile(r"^/(index|about|contact|newsletter|checkout|thanks)$")
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        p = self.path.split("?")[0]
        if p in PAGES: self.path = PAGES[p]
        elif BOOK.match(p): self.path = "/book.html"
        elif p.startswith("/api/"):
            self.send_response(404); self.end_headers(); return
        return super().do_GET()
http.server.ThreadingHTTPServer(("", 8080), H).serve_forever()

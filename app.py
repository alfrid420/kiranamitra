#!/usr/bin/env python3
"""KiranaMitra — one-command run: python3 app.py  (PORT env supported, stdlib only)"""
import json, os, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import core

STATE = core.fresh_state()
FESTIVAL = {"on": False}
STATIC = Path(__file__).parent / "static"

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send_json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def send_error_code(self, code, http=400):
        # Always a stable machine code + plain message — never a traceback
        # or a raw Python exception string.
        if code not in core.ERROR_MESSAGES: code = "bad_request"
        self.send_json({"error": core.ERROR_MESSAGES[code], "code": code}, http)
    def body(self):
        try:
            n = int(self.headers.get("Content-Length", 0))
        except (TypeError, ValueError):
            raise ValueError("bad_request")
        if n < 0 or n > 1000000: raise ValueError("bad_request")
        raw = self.rfile.read(n) if n else b""
        if not raw: return {}
        try:
            d = json.loads(raw)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise ValueError("bad_request")
        if not isinstance(d, dict): raise ValueError("bad_request")
        return d
    def do_GET(self):
        try:
            url = urlparse(self.path)
            if url.path in ("/", "/index.html"):
                b = (STATIC / "index.html").read_bytes()
                self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
            elif url.path == "/api/health": self.send_json({"ok": True, "app": "KiranaMitra"})
            elif url.path == "/api/brief":
                q = parse_qs(url.query)
                budget = q.get("budget", ["6000"])[0]
                if not re.fullmatch(r"-?\d+", budget.strip()):
                    raise ValueError("budget_invalid")
                lang = q.get("lang", ["en"])[0]
                if lang not in core.LANGS: raise ValueError("lang_invalid")
                self.send_json(core.morning_brief(STATE, int(budget), FESTIVAL["on"], lang))
            elif url.path == "/api/state":
                self.send_json({"shop": STATE.get("shop"), "owner": STATE.get("owner"),
                                "customers": STATE["customers"], "entries": STATE["entries"],
                                "inventory": STATE["inventory"], "orders": STATE.get("orders", []),
                                "sales": core.sales_summary(STATE), "log": STATE.get("log", []),
                                "actions": STATE["actions"], "festival": FESTIVAL["on"], "synthetic": True})
            else: self.send_error_code("not_found", 404)
        except ValueError as e:
            self.send_error_code(str(e))
        except Exception:
            self.send_error_code("bad_request")
    def do_POST(self):
        try:
            d = self.body()
            if self.path == "/api/entry": self.send_json(core.parse_entry(d.get("text", ""), STATE))
            elif self.path == "/api/action": self.send_json(core.apply_action(STATE, d.get("kind"), d.get("ref")))
            elif self.path == "/api/scenario":
                note = core.apply_scenario(STATE, d.get("name"))
                if d.get("name") == "festival": FESTIVAL["on"] = not FESTIVAL["on"]
                self.send_json({**note, "festival": FESTIVAL["on"]})
            elif self.path == "/api/command":
                self.send_json(core.handle_command(STATE, d.get("text", ""), d.get("lang", "en"),
                                                   d.get("budget", 6000), FESTIVAL["on"]))
            elif self.path == "/api/order":
                if d.get("status"): self.send_json(core.set_order_status(STATE, d.get("id"), d.get("status")))
                else: self.send_json(core.add_order(STATE, d.get("customer", ""), d.get("item", ""),
                                                    d.get("amount", 0), d.get("payment", "Cash")))
            elif self.path == "/api/manual":
                self.send_json(core.manual_add(
                    STATE, d.get("kind"), d.get("name", ""), d.get("amount"),
                    d.get("item", ""), d.get("qty"), d.get("price"),
                    d.get("sku", ""), d.get("customer", "")))
            elif self.path == "/api/bill":
                self.send_json(core.add_bill(STATE, d.get("text", ""), d.get("request_id")))
            elif self.path == "/api/stock": self.send_json(core.adjust_stock(STATE, d.get("sku"), d.get("delta", 0)))
            elif self.path == "/api/reset":
                STATE.clear(); STATE.update(core.fresh_state()); FESTIVAL["on"] = False
                self.send_json({"code": "reset_done", "message": "Demo reset to synthetic seed data."})
            else: self.send_error_code("not_found", 404)
        except ValueError as e:
            self.send_error_code(str(e))
        except Exception:
            self.send_error_code("bad_request")
    def _method_not_allowed(self): self.send_error_code("method_not_allowed", 405)
    do_PUT = do_PATCH = do_DELETE = do_OPTIONS = _method_not_allowed

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    print(f"KiranaMitra running at http://localhost:{port}")
    ThreadingHTTPServer(("0.0.0.0", port), H).serve_forever()

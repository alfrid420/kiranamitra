#!/usr/bin/env python3
"""Build demo-standalone.html: the exact local UI + in-browser engine.

The demo artifact (slug udhaarsetu-demo) is this single file, so what judges
see in the artifact is byte-for-byte the same interface as `python3 app.py`.
Regenerate after any UI/engine change:  python3 make_demo.py
"""
import json
from pathlib import Path

HERE = Path(__file__).parent
import sys
sys.path.insert(0, str(HERE))
import core

ui = (HERE / "static" / "index.html").read_text(encoding="utf-8")
engine = (HERE / "demo-engine.js").read_text(encoding="utf-8")
engine = engine.replace("__SEED_JSON__", json.dumps(core.SEED, ensure_ascii=False))
marker = "/* ================= app logic ================= */"
assert marker in ui, "app-logic marker missing in static/index.html"
out = ui.replace(marker, engine + "\n" + marker, 1)
(HERE / "demo-standalone.html").write_text(out, encoding="utf-8")
print(f"demo-standalone.html written ({len(out)} bytes)")

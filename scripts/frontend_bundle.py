"""Combine actual ES module source for the existing deterministic VM regressions.

Production loads native ES modules. This helper is for the legacy offline DOM tests;
the browser test suite exercises actual imports and rendering.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULES = ["financial","translations","preferences","common","api","news","history","report","markets","indicators","app"]

def test_bundle():
    config = "const RULES=" + json.dumps(json.loads((ROOT / "config/rules.json").read_text())) + ";\n"
    config += "const SOURCES=" + json.dumps(json.loads((ROOT / "config/sources.json").read_text())) + ";\n"
    parts = [config]
    for name in MODULES:
        code = (ROOT / "frontend/js" / (name + ".js")).read_text(encoding="utf-8")
        code = re.sub(r"^(?:import .*?;|export \{.*?\};)\s*$", "", code, flags=re.MULTILINE)
        parts.append(re.sub(r"^export (?=(?:async )?function\b)", "", code, flags=re.MULTILINE))
    return "\n".join(parts)

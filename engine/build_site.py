"""Build the explicit public Pages artifact; no inboxes, tests or private data."""
import shutil
from pathlib import Path
from engine.core import ROOT


def build():
    out = ROOT / "_site"
    if out.exists():
        shutil.rmtree(out)
    out.mkdir()
    for name in ("index.html", "LICENSE.txt"):
        shutil.copy2(ROOT / name, out / name)
    for directory in ("frontend", "data", "archive"):
        source = ROOT / directory
        if source.exists():
            shutil.copytree(source, out / directory)
    (out / "config").mkdir()
    for name in ("rules.json", "sources.json"):
        shutil.copy2(ROOT / "config" / name, out / "config" / name)
    (out / ".nojekyll").touch()


if __name__ == "__main__":
    build()

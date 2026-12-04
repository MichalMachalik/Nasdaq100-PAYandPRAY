#!/usr/bin/env python3
"""Version static dependencies by content, including transitive ES module imports.

GitHub Pages and browsers can cache individual assets even when index.html is
reloaded. Keep every dependency URL tied to the content actually being served.
Run this after editing frontend files; CI rejects out-of-date asset versions.
"""
import argparse
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML_ASSET = re.compile(r'''(?P<prefix>\b(?:href|src)=\s*["'])(?P<path>\./frontend/[^"'?]+\.(?:css|js))(?:\?v=[\da-f]+)?(?=["'])''')
JS_IMPORT = re.compile(r'''(?m)^(?P<prefix>\s*import\s+(?:[^\n;]*?\sfrom\s+)?["'])(?P<path>\.{1,2}/[^"'?]+\.(?:js|json))(?:\?v=[\da-f]+)?(?=["'])''')


def versioned_files(root=ROOT):
    """Return the intended contents for the reachable assets and HTML entry."""
    root = root.resolve()
    rendered = {}
    active = set()

    def render(path):
        path = path.resolve()
        if not path.is_relative_to(root):
            raise ValueError(f"Asset outside site: {path}")
        if path in rendered:
            return rendered[path]
        if path in active:
            raise ValueError(f"Circular static asset dependency: {path}")
        active.add(path)
        # Read/write bytes, so the version hashes describe exactly what Pages serves.
        current = path.read_bytes().decode("utf-8")
        pattern = HTML_ASSET if path == root / "index.html" else JS_IMPORT if path.suffix == ".js" else None

        def replace(match):
            relative = match.group("path")
            content = render(path.parent / relative)
            revision = hashlib.sha256(content.encode("utf-8")).hexdigest()[:16]
            return f'{match.group("prefix")}{relative}?v={revision}'

        result = pattern.sub(replace, current) if pattern else current
        active.remove(path)
        rendered[path] = result
        return result

    render(root / "index.html")
    return rendered


def sync_assets(root=ROOT, check=False):
    changes = []
    for path, content in versioned_files(root).items():
        encoded = content.encode("utf-8")
        if path.read_bytes() != encoded:
            changes.append(path.relative_to(root))
            if not check:
                path.write_bytes(encoded)
    if check and changes:
        raise ValueError("Outdated static asset versions; run python scripts/version_assets.py: " + ", ".join(map(str, changes)))
    return changes


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    changes = sync_assets(check=args.check)
    print("Versioned static assets:", ", ".join(map(str, changes)) if changes else "up to date")

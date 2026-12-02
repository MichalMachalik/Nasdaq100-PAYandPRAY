"""Shared UTC, configuration and atomic JSON primitives."""
import json
import math
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
PRAGUE = ZoneInfo("Europe/Prague")


def read_json(path, default=None):
    path = Path(path)
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def config(name):
    return read_json(ROOT / "config" / (name + ".json"))


def utc_now():
    return datetime.now(timezone.utc)


def iso_utc(value):
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def parse_utc(value):
    if not isinstance(value, str) or not re.match(r"^\d{4}-\d{2}-\d{2}T", value):
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc) if dt.tzinfo is not None else None
    except ValueError:
        return None


def parse_prague(value):
    """Legacy display times; do not guess an ambiguous autumn DST hour."""
    m = re.fullmatch(r"(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s+(CET|CEST))?", str(value or "").strip())
    if not m:
        return None
    day, month, year, hour, minute = map(int, m.groups()[:5])
    try:
        local = datetime(year, month, day, hour, minute, int(m[6] or 0))
    except ValueError:
        return None
    candidates = set()
    for fold in (0, 1):
        dt = local.replace(tzinfo=PRAGUE, fold=fold)
        utc = dt.astimezone(timezone.utc)
        if utc.astimezone(PRAGUE).replace(tzinfo=None) == local and (not m[7] or dt.tzname() == m[7]):
            candidates.add(utc)
    return next(iter(candidates)) if len(candidates) == 1 else None


def age_minutes(value, now):
    dt = parse_utc(value)
    return (now - dt).total_seconds() / 60 if dt else math.inf


def atomic_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == payload:
        return False
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(payload)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)
    return True

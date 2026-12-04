"""Read-only JSON archive analysis via a disposable SQLite projection."""

import argparse
import hashlib
import json
import math
import os
import re
import sqlite3
from datetime import date
from pathlib import Path

from engine.core import PRAGUE, ROOT, parse_prague, parse_utc

SCHEMA = ROOT / "analysis" / "schema.sql"


def text(value):
    return value if isinstance(value, str) else None


def payload(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, allow_nan=False)


def utc_stamp(value):
    # Fixed-width UTC representation keeps the SQL ordering deterministic.
    return value.isoformat(timespec="microseconds").replace("+00:00", "Z") if value else None


def timed_observation(row):
    """Preserve date-only, explicit clock time, and unknown as distinct cases."""
    raw = text(row.get("time"))
    if row.get("observedAtUtc") is not None:
        instant = parse_utc(row["observedAtUtc"])
        if instant:
            return instant.astimezone(PRAGUE).date().isoformat(), utc_stamp(instant), "instant"
        return None, None, "unknown"
    if not raw:
        return None, None, "unknown"
    cleaned = re.sub(r"\s+\([^()]*\)\s*$", "", raw.strip())
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", cleaned):
        try:
            return date.fromisoformat(cleaned).isoformat(), None, "date"
        except ValueError:
            return None, None, "unknown"
    # Historical rows include ISO-like Prague display times with CET/CEST.
    legacy = re.fullmatch(
        r"(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}:\d{2}(?::\d{2})?)(?:\s+(CET|CEST))?",
        cleaned,
    )
    if legacy:
        y, m, d, clock, zone = legacy.groups()
        cleaned = f"{d}. {m}. {y} {clock}" + (f" {zone}" if zone else "")
    instant = parse_utc(cleaned) or parse_prague(cleaned)
    if instant:
        return instant.astimezone(PRAGUE).date().isoformat(), utc_stamp(instant), "instant"
    return None, None, "unknown"


def report_timestamp(row):
    explicit = row.get("reportAtUtc")
    instant = parse_utc(explicit) if explicit is not None else parse_prague(row.get("time"))
    return (utc_stamp(instant), instant.astimezone(PRAGUE).date().isoformat()) if instant else (None, None)


def translated_summary(row):
    translations = row.get("translations")
    pair = translations.get("summary") if isinstance(translations, dict) else None
    if isinstance(pair, dict) and isinstance(row.get("summary"), str):
        en = pair.get("en")
        if pair.get("cs") == row["summary"] and isinstance(en, str) and en.strip():
            return en
    return None


def valid_price(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    try:
        price = float(value)
        return price if math.isfinite(price) and price > 0 else None
    except (OverflowError, ValueError):
        return None


def import_archive(conn, source):
    """Import every row in source order without merging, deleting, or guessing."""
    raw = Path(source).read_bytes()
    archive = json.loads(raw)
    if not isinstance(archive, dict) or archive.get("schemaVersion") != 1:
        raise ValueError("Unsupported archive schema")
    if not all(isinstance(archive.get(key), list) for key in ("archive", "history")):
        raise ValueError("Expected archive and history arrays")
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))
    with conn:
        conn.executemany("INSERT INTO metadata VALUES (?, ?)", [
            ("projection_schema", "1"),
            ("source_sha256", hashlib.sha256(raw).hexdigest()),
            ("source_schema_version", str(archive["schemaVersion"])),
        ])
        for row_no, value in enumerate(archive["archive"], 1):
            row = value if isinstance(value, dict) else {}
            at, day = report_timestamp(row)
            conn.execute("INSERT INTO reports VALUES (?, ?, ?, ?, ?, ?, ?)", (
                row_no, text(row.get("time")), at, day, text(row.get("summary")),
                translated_summary(row), payload(value),
            ))
            refs = row.get("sourceLinks")
            if not isinstance(refs, list):
                refs = row.get("sources")
            for link_no, ref in enumerate(refs if isinstance(refs, list) else [], 1):
                if isinstance(ref, dict) and isinstance(ref.get("url"), str):
                    conn.execute("INSERT INTO report_sources VALUES (?, ?, ?, ?)", (
                        row_no, link_no, text(ref.get("label")) or text(ref.get("name")), ref["url"],
                    ))
        for row_no, value in enumerate(archive["history"], 1):
            row = value if isinstance(value, dict) else {}
            day, at, precision = timed_observation(row)
            conn.execute("INSERT INTO ndx_observations VALUES (?, ?, ?, ?, ?, ?, ?)", (
                row_no, text(row.get("time")), day, at, precision,
                valid_price(row.get("ndx")), payload(value),
            ))
    if conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0] != len(archive["archive"]):
        raise RuntimeError("Report import count mismatch")
    if conn.execute("SELECT COUNT(*) FROM ndx_observations").fetchone()[0] != len(archive["history"]):
        raise RuntimeError("History import count mismatch")


def summarize(conn):
    reports, dated, translated = conn.execute(
        "SELECT COUNT(*), COUNT(report_at_utc), COUNT(summary_en) FROM reports"
    ).fetchone()
    counts = dict(conn.execute("SELECT precision, COUNT(*) FROM ndx_observations GROUP BY precision"))
    return {
        "source_sha256": conn.execute("SELECT value FROM metadata WHERE key='source_sha256'").fetchone()[0],
        "reports": reports,
        "timestamped_reports": dated,
        "translated_reports": translated,
        "ndx_observations": sum(counts.values()),
        "observation_precision": {key: counts.get(key, 0) for key in ("date", "instant", "unknown")},
        "unambiguous_timed_observations": conn.execute(
            "SELECT COUNT(*) FROM unambiguous_timed_observations"
        ).fetchone()[0],
        "latest_report_utc": conn.execute("SELECT MAX(report_at_utc) FROM reports").fetchone()[0],
        "scope": "Archived observations and editorial records; not a point-in-time strategy backtest.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "archive" / "reports.json")
    parser.add_argument("--output", type=Path, help="Create a new local SQLite file; default is in memory")
    args = parser.parse_args()
    created = False
    conn = None
    try:
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            # Refuse to overwrite any existing file, including the source archive.
            fd = os.open(args.output, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
            created = True
        conn = sqlite3.connect(str(args.output) if args.output else ":memory:")
        import_archive(conn, args.source)
        print(json.dumps(summarize(conn), ensure_ascii=False, indent=2))
    except BaseException:
        if conn:
            conn.close()
            conn = None
        if created:
            args.output.unlink(missing_ok=True)
        raise
    finally:
        if conn:
            conn.close()


if __name__ == "__main__":
    main()

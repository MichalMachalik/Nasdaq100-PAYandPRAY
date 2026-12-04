import json
import sqlite3

from engine.archive_analysis import import_archive, summarize, timed_observation, valid_price


def test_timestamp_precision_and_dst():
    assert timed_observation({"time": "2026-11-09"}) == ("2026-11-09", None, "date")
    assert timed_observation({"time": "2026-11-17 19:38:16 CET (intradenní cash)"}) == (
        "2026-11-17", "2026-11-17T18:38:16.000000Z", "instant"
    )
    assert timed_observation({"time": "25. 10. 2026 02:30"}) == (None, None, "unknown")
    assert timed_observation({"time": "25. 10. 2026 02:30 CET"})[1] == "2026-10-25T01:30:00.000000Z"
    assert timed_observation({"time": "25. 10. 2026 02:30 CEST"})[1] == "2026-10-25T00:30:00.000000Z"
    assert timed_observation({"time": "2026-02-30"}) == (None, None, "unknown")
    assert timed_observation({"time": "2026-11-09", "observedAtUtc": "invalid"}) == (None, None, "unknown")


def test_no_coerced_or_nonfinite_prices():
    for value in (True, "20000", 0, -1, float("nan"), float("inf"), None):
        assert valid_price(value) is None
    assert valid_price(20000) == 20000


def test_archive_is_losslessly_projected_without_fabricated_returns(tmp_path):
    original = {
        "time": "04. 12. 2026 10:56 CET",
        "summary": "Původní report",
        "translations": {"summary": {"cs": "Původní report", "en": "Original report"}},
        "sourceLinks": [{"label": "Nasdaq", "url": "https://indexes.nasdaq.com/"}],
    }
    stale = {**original, "summary": "Jiný report"}
    archive = {
        "schemaVersion": 1,
        "archive": [original, stale, {"time": "unknown", "summary": "Keep me"}],
        "history": [
            {"time": "2026-12-01", "ndx": 100},
            {"time": "01. 12. 2026 15:00 CET", "ndx": 100},
            {"time": "01. 12. 2026 16:00 CET", "ndx": 103},
            {"time": "01. 12. 2026 16:00 CET", "ndx": 104},
            {"time": "01. 12. 2026 17:00 CET", "ndx": 110},
            {"time": "01. 12. 2026 17:00 CET", "ndx": 110},
            {"time": "unknown", "ndx": "bad"},
        ],
    }
    source = tmp_path / "reports.json"
    source.write_text(json.dumps(archive), encoding="utf-8")
    before = source.read_bytes()
    conn = sqlite3.connect(":memory:")
    try:
        import_archive(conn, source)
        summary = summarize(conn)
        assert summary["reports"] == 3
        assert summary["timestamped_reports"] == 2
        assert summary["translated_reports"] == 1
        assert summary["ndx_observations"] == 7
        assert summary["observation_precision"] == {"date": 1, "instant": 5, "unknown": 1}
        assert summary["unambiguous_timed_observations"] == 2
        assert [json.loads(x[0]) for x in conn.execute(
            "SELECT original_json FROM reports ORDER BY row_no"
        )] == archive["archive"]
        assert [json.loads(x[0]) for x in conn.execute(
            "SELECT original_json FROM ndx_observations ORDER BY row_no"
        )] == archive["history"]
        assert conn.execute("SELECT COUNT(*) FROM report_sources").fetchone()[0] == 2
        changes = conn.execute("SELECT change_percent FROM ndx_observation_changes").fetchall()
        assert len(changes) == 1
        assert abs(changes[0][0] - 10) < 1e-10
        assert source.read_bytes() == before
    finally:
        conn.close()

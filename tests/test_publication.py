from datetime import datetime, timezone
from engine.core import atomic_json, parse_prague, read_json
from engine.publisher import merge_archive, publish_reports
from engine.validation import filter_news, trusted_news_url

NOW = datetime(2026, 12, 2, 21, 10, tzinfo=timezone.utc)


def news(**changes):
    return dict(title="GLE: odkoupí vlastní akcie a zruší je.", eventKey="fixture",
                publishedAtPrague="02. 12. 2026, 18:09", publicationTimeVerified=True,
                source="Reuters", url="https://www.reuters.com/fixture", importanceScore=80,
                euRelevant=True, ndxRelevant=True, **changes)


def test_same_source_rules_for_both_markets():
    good = news()
    bad = {**good, "url": "https://raw.githubusercontent.com/x/y/z", "eventKey": "bad"}
    missing = {**good, "eventKey": "missing", "ndxRelevant": False, "euRelevant": False}
    for market in ("ndx", "eu"):
        rows, errors = filter_news([good, bad, missing], market, NOW)
        assert rows == [good] and len(errors) == 2
    assert not trusted_news_url("https://reuters.com.evil.example/a", "Reuters")
    assert not trusted_news_url("https://kfgo.com/anything", "Unknown")
    assert trusted_news_url("https://kfgo.com/anything", "Reuters (KFGO)")


def test_history_sorted_without_losing_records():
    first = {"time": "23. 11. 2026 20:08 CET", "summary": "old"}
    last = {"time": "02. 12. 2026 22:00 CET", "summary": "new"}
    assert merge_archive([first, last], [first]) == [last, first]
    assert parse_prague("25. 10. 2026 02:30") is None
    assert parse_prague("25. 10. 2026 02:30 CET") != parse_prague("25. 10. 2026 02:30 CEST")


def test_partial_eu_never_advances_complete_timestamp(tmp_path):
    old = {"schemaVersion": 1, "id": "eu-market-news", "checkedAtUtc": "2026-11-30T02:20:45Z", "news": [news()]}
    atomic_json(tmp_path / "data/eu-news.json", old)
    candidate = {**old, "checkedAtUtc": "2026-12-02T21:09:00Z", "lastAttemptAtUtc": "2026-12-02T21:09:00Z", "checkStatus": "partial"}
    atomic_json(tmp_path / "inbox/eu-news.json", candidate)
    status = {}
    publish_reports(tmp_path, NOW, status)
    result = read_json(tmp_path / "data/eu-news.json")
    assert result["checkedAtUtc"] == old["checkedAtUtc"]
    assert status["eu-news"]["status"] == "partial"
    assert result["news"] == old["news"]


def test_translation_does_not_duplicate_or_remove_archived_reports():
    original = {"time": "02. 12. 2026 22:00 CET", "summary": "Původní report"}
    translated = {**original, "translations": {"summary": {"cs": "Původní report", "en": "Original report"}}}
    stale = {**original, "translations": {"summary": {"cs": "Jiný text", "en": "Different text"}}}
    assert merge_archive([original], [translated], [original], [stale]) == [translated]
    another = {"time": "01. 12. 2026 22:00 CET", "summary": "Starší report"}
    assert merge_archive([another, original], [translated]) == [translated, another]

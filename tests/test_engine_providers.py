from datetime import datetime, timezone
from engine.calendar import last_completed_session
from engine.providers.treasury import parse_xml, parse_fred, current_treasury


def test_treasury_xml_and_fred_common_date():
    now = datetime(2026, 12, 2, 22, tzinfo=timezone.utc)
    xml = """<feed xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata"
    xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices"><entry><m:properties>
    <d:NEW_DATE>2026-12-01T00:00:00</d:NEW_DATE><d:BC_2YEAR>4.5</d:BC_2YEAR>
    <d:BC_10YEAR>4.9</d:BC_10YEAR><d:BC_30YEAR>5.2</d:BC_30YEAR></m:properties></entry></feed>"""
    assert parse_xml(xml, now) == ("2026-12-01", [4.5, 4.9, 5.2])
    csv = "observation_date,DGS2,DGS10,DGS30\n2026-12-01,4.5,4.9,5.2\n2026-12-02,4.6,.,5.3\n"
    assert parse_fred(csv, now) == ("2026-12-01", [4.5, 4.9, 5.2])

    def fetch(url):
        if "fred.stlouisfed.org" in url:
            return csv
        raise OSError("404")

    obs, rates, source = current_treasury(now, fetch, lambda *_: None, "https://example.invalid/{year}")
    assert obs == "2026-12-01" and rates == [4.5, 4.9, 5.2] and "fred.stlouisfed.org" in source


def test_calendar_thanksgiving_and_early_close():
    assert last_completed_session(datetime(2026, 11, 26, 22, tzinfo=timezone.utc)).isoformat() == "2026-11-25"
    assert last_completed_session(datetime(2026, 11, 27, 18, 30, tzinfo=timezone.utc)).isoformat() == "2026-11-27"
    assert last_completed_session(datetime(2026, 12, 2, 21, 5, tzinfo=timezone.utc)).isoformat() == "2026-12-01"

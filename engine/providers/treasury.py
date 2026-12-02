"""Dated Treasury CMT observations. Official XML first, then CSV/table and Fed H.15."""
import csv
import io
import math
import xml.etree.ElementTree as ET
from datetime import date
from bs4 import BeautifulSoup

XML_URL = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml"
           "?data=daily_treasury_yield_curve&field_tdr_date_value={year}")
TABLE_URL = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView"
             "?field_tdr_date_value={year}&type=daily_treasury_yield_curve")
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS2,DGS10,DGS30"


def choose(rows, now):
    candidates = []
    for stamp, raw in rows:
        try:
            obs = date.fromisoformat(stamp[:10])
            values = [float(v) for v in raw]
            if 0 <= (now.date() - obs).days <= 7 and len(values) == 3 and all(math.isfinite(v) and 0 <= v <= 15 for v in values):
                candidates.append((obs.isoformat(), values))
        except (ValueError, TypeError):
            continue
    if not candidates:
        raise ValueError("No recent common-date 2Y/10Y/30Y CMT observations")
    latest = max(x[0] for x in candidates)
    values = {tuple(x[1]) for x in candidates if x[0] == latest}
    if len(values) != 1:
        raise ValueError("Conflicting Treasury observations")
    return latest, list(next(iter(values)))


def parse_xml(text, now):
    if len(text) > 10_000_000:
        raise ValueError("Treasury XML exceeds size limit")
    root = ET.fromstring(text)
    rows = []
    for node in root.iter():
        if node.tag.rsplit("}", 1)[-1].lower() != "properties":
            continue
        row = {e.tag.rsplit("}", 1)[-1].upper(): e.text for e in node}
        rows.append((row.get("NEW_DATE") or "", [row.get(k) for k in ("BC_2YEAR", "BC_10YEAR", "BC_30YEAR")]))
    return choose(rows, now)


def parse_fred(text, now):
    rows = [(row.get("observation_date") or row.get("DATE") or "", [row.get(k) for k in ("DGS2", "DGS10", "DGS30")])
            for row in csv.DictReader(io.StringIO(text))]
    return choose(rows, now)


def parse_table(text, now, parse_csv):
    soup = BeautifulSoup(text, "html.parser")
    for table in soup.find_all("table"):
        headers = [th.get_text(" ", strip=True) for th in table.select("thead th")]
        if not {"Date", "2 Yr", "10 Yr", "30 Yr"}.issubset(headers):
            continue
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(["Date", "2 Yr", "10 Yr", "30 Yr"])
        positions = [headers.index(k) for k in ("Date", "2 Yr", "10 Yr", "30 Yr")]
        for row in table.select("tbody tr"):
            cells = row.find_all("td")
            if len(cells) >= len(headers):
                writer.writerow([cells[i].get_text(" ", strip=True) for i in positions])
        return parse_csv(out.getvalue(), now)
    raise ValueError("No official Treasury yield table")


def current_treasury(now, fetch, parse_csv, csv_url, minimum_date=""):
    endpoints = [
        (XML_URL.format(year=now.year), parse_xml),
        (csv_url.format(year=now.year), parse_csv),
        (TABLE_URL.format(year=now.year), lambda text, dt: parse_table(text, dt, parse_csv)),
        (FRED_URL, parse_fred),
    ]
    failures = []
    for url, parser in endpoints:
        try:
            obs, rates = parser(fetch(url), now)
            if obs < minimum_date:
                raise ValueError("source predates published observation")
            return obs, rates, url
        except Exception as exc:
            failures.append(url.split("?")[0] + ": " + str(exc))
    raise ValueError("All Treasury/H.15 sources unavailable: " + "; ".join(failures))

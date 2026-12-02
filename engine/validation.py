"""Shared schema and cross-field validation at the publication boundary."""
import math
import re
from datetime import timedelta
from functools import lru_cache
from urllib.parse import urlsplit
from jsonschema import Draft202012Validator, FormatChecker
from engine.core import ROOT, PRAGUE, config, parse_prague, parse_utc, read_json

RULES = config("rules")
SOURCES = config("sources")


@lru_cache(maxsize=None)
def validator(name):
    schema = read_json(ROOT / "schemas" / (name + ".schema.json"))
    return Draft202012Validator(schema, format_checker=FormatChecker())


def validate(name, data):
    validator(name).validate(data)
    if name == "markets":
        expected = {"WTI", "Brent", "Natural Gas", "Gasoline", "EU Gas", "Gold", "EUR/USD", "EUR/CZK", "USD/CZK"}
        if {q["id"] for q in data["quotes"]} != expected:
            raise ValueError("Incomplete market instruments")
    elif name == "breadth":
        n = data["eligibleSecurities"]
        if data["aboveCount"] + data["atOrBelowCount"] != n or abs(100 * data["aboveCount"] / n - data["abovePct"]) > .11 or abs(data["abovePct"] + data["belowPct"] - 100) > .11:
            raise ValueError("Inconsistent breadth counts")
    elif name == "economy":
        if {x["id"] for x in data["rates"]} != {"FED", "ECB", "ČNB"} or {x["id"] for x in data["gdp"]} != {"USA", "EU", "ČR"}:
            raise ValueError("Incomplete economy regions")
        for rate in data["rates"]:
            values = [rate.get("lowerPercent"), rate.get("upperPercent")] if rate["id"] == "FED" else [rate.get("valuePercent")]
            if any(not isinstance(v, (int, float)) or not math.isfinite(v) for v in values):
                raise ValueError("Invalid central bank rate")
    return data


def trusted_news_url(url, label=""):
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        if parts.scheme != "https" or parts.username or parts.password or parts.port not in (None, 443):
            return False
    except (ValueError, TypeError):
        return False

    def matches(domain):
        return host == domain or host.endswith("." + domain)

    if any(matches(d) for d in ("github.com", "github.io", "githubusercontent.com", "githubassets.com", "gitlab.com")):
        return False
    for domain, agency in SOURCES["syndicatedDomains"].items():
        if matches(domain):
            return re.search(agency, label or "", re.I) is not None
    return any(matches(d) for d in SOURCES["newsDomains"])


def news_time(item):
    raw = item.get("publishedAtUtc")
    local = item.get("publishedAtPrague")
    if raw is not None:
        utc = parse_utc(raw)
        if not utc:
            return None
        m = re.fullmatch(r"(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}),?\s+(\d{1,2}):(\d{2})", str(local or ""))
        if not m:
            return None
        d = utc.astimezone(PRAGUE)
        return utc if tuple(map(int, m.groups())) == (d.day, d.month, d.year, d.hour, d.minute) else None
    return parse_prague(local)


def rank_score(base, age_hours):
    policy = RULES["news"]
    age = max(0, min(age_hours, policy["windowHours"]))
    value = base * (1 - policy["penaltyWeight"] * (1 - .5 ** (age / policy["decayHours"])))
    return math.floor(value + .5)


def filter_news(items, market, now):
    """Expire normally, reject unverified candidates; never truncate article text."""
    relevance = "ndxRelevant" if market == "ndx" else "euRelevant"
    good, problems = [], []
    for item in items if isinstance(items, list) else []:
        try:
            validate("news", item)
            if item.get(relevance) is not True:
                raise ValueError("missing explicit market relevance")
            if not trusted_news_url(item["url"], item["source"]):
                raise ValueError("unapproved source")
            if any(not trusted_news_url(x["url"], x["label"]) for x in item.get("sourceLinks", [])):
                raise ValueError("unapproved secondary source")
            at = news_time(item)
            if at is None or at > now:
                raise ValueError("invalid or future publication time")
            age = (now - at).total_seconds() / 3600
            if age > RULES["news"]["windowHours"]:
                continue
            good.append((rank_score(item["importanceScore"], age), at, item))
        except Exception as exc:
            key = item.get("eventKey", "unknown") if isinstance(item, dict) else "invalid"
            problems.append(str(key) + ": " + str(exc).split("\n")[0][:160])
    good.sort(key=lambda x: (x[0], x[1]), reverse=True)
    keys, urls, result = set(), set(), []
    for _, _, item in good:
        if item["eventKey"] not in keys and item["url"] not in urls:
            keys.add(item["eventKey"])
            urls.add(item["url"])
            result.append(item)
        if len(result) == RULES["news"][market]["pool"]:
            break
    return result, problems

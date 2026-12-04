-- Run with sqlite3 .analysis/archive.sqlite < analysis/queries.sql
.headers on
.mode column

SELECT * FROM metadata ORDER BY key;

SELECT * FROM report_daily_coverage ORDER BY prague_day DESC LIMIT 14;

SELECT precision, COUNT(*) AS rows, COUNT(ndx) AS valid_prices
FROM ndx_observations
GROUP BY precision;

-- Original quotes with ambiguous/conflicting timestamps remain available.
SELECT observed_at_utc, COUNT(DISTINCT ndx) AS distinct_prices
FROM ndx_observations
WHERE precision = 'instant' AND ndx IS NOT NULL
GROUP BY observed_at_utc
HAVING COUNT(DISTINCT ndx) > 1;

-- These are moves between observed quotations, NOT daily or strategy returns.
SELECT previous_at_utc, observed_at_utc, ROUND(change_percent, 4) AS change_pct
FROM ndx_observation_changes
ORDER BY julianday(observed_at_utc) DESC, observed_at_utc DESC
LIMIT 20;

SELECT label, COUNT(*) AS references
FROM report_sources
GROUP BY label
ORDER BY references DESC, label
LIMIT 20;

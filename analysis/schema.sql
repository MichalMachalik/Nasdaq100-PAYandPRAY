-- Local, rebuildable analytical projection; JSON is the source of truth.
PRAGMA foreign_keys = ON;

CREATE TABLE metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE reports (
    row_no INTEGER PRIMARY KEY,
    time_raw TEXT,
    report_at_utc TEXT,
    prague_day TEXT,
    summary_cs TEXT,
    summary_en TEXT,
    original_json TEXT NOT NULL
);
CREATE INDEX reports_by_time ON reports(report_at_utc);
CREATE INDEX reports_by_day ON reports(prague_day);

CREATE TABLE report_sources (
    report_row_no INTEGER NOT NULL REFERENCES reports(row_no),
    link_no INTEGER NOT NULL,
    label TEXT,
    url TEXT NOT NULL,
    PRIMARY KEY (report_row_no, link_no)
) WITHOUT ROWID;

CREATE TABLE ndx_observations (
    row_no INTEGER PRIMARY KEY,
    time_raw TEXT,
    observation_day TEXT,
    observed_at_utc TEXT,
    precision TEXT NOT NULL CHECK (precision IN ('date', 'instant', 'unknown')),
    ndx REAL CHECK (ndx IS NULL OR ndx > 0),
    original_json TEXT NOT NULL,
    CHECK (
        (precision = 'instant' AND observed_at_utc IS NOT NULL AND observation_day IS NOT NULL)
        OR (precision = 'date' AND observed_at_utc IS NULL AND observation_day IS NOT NULL)
        OR (precision = 'unknown' AND observed_at_utc IS NULL AND observation_day IS NULL)
    )
);
CREATE INDEX observations_by_time ON ndx_observations(observed_at_utc);

CREATE VIEW report_daily_coverage AS
SELECT prague_day, COUNT(*) AS reports,
       SUM(CASE WHEN summary_en IS NOT NULL THEN 1 ELSE 0 END) AS translated_reports
FROM reports
WHERE prague_day IS NOT NULL
GROUP BY prague_day;

-- Do not infer a closing quote or invent a clock time for date-only values.
-- Exclude timestamps at which different prices are recorded.
CREATE VIEW unambiguous_timed_observations AS
SELECT observed_at_utc, MIN(ndx) AS ndx, COUNT(*) AS source_rows
FROM ndx_observations
WHERE precision = 'instant' AND ndx IS NOT NULL
GROUP BY observed_at_utc
HAVING COUNT(DISTINCT ndx) = 1;

-- Observed-to-observed change, not a daily return or strategy backtest.
CREATE VIEW ndx_observation_changes AS
WITH ordered AS (
    SELECT observed_at_utc, ndx,
           LAG(observed_at_utc) OVER (ORDER BY julianday(observed_at_utc), observed_at_utc) AS previous_at_utc,
           LAG(ndx) OVER (ORDER BY julianday(observed_at_utc), observed_at_utc) AS previous_ndx
    FROM unambiguous_timed_observations
)
SELECT previous_at_utc, observed_at_utc, previous_ndx, ndx,
       (ndx / previous_ndx - 1) * 100 AS change_percent
FROM ordered
WHERE previous_ndx IS NOT NULL;

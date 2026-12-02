"""Cash Nasdaq session boundaries, including holidays and early closes."""
from datetime import timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo
import pandas_market_calendars as mcal

NY = ZoneInfo("America/New_York")


@lru_cache(maxsize=1)
def cash_calendar():
    return mcal.get_calendar("NASDAQ")


def cash_sessions(start, end):
    return [stamp.date() for stamp in cash_calendar().valid_days(start_date=start, end_date=end)]


def last_completed_session(now, delay_minutes=20):
    end = now.astimezone(NY).date()
    schedule = cash_calendar().schedule(start_date=end - timedelta(days=14), end_date=end)
    completed = schedule[schedule["market_close"] <= now - timedelta(minutes=delay_minutes)]
    if completed.empty:
        raise ValueError("No completed Nasdaq session in calendar window")
    return completed.index[-1].date()


def futures_session_open(now):
    """CME equity calendar; an unavailable calendar is unknown, not closed."""
    try:
        cal = mcal.get_calendar("CME_Equity")
        day = now.astimezone(NY).date()
        schedule = cal.schedule(start_date=day - timedelta(days=2), end_date=day + timedelta(days=2), interruptions=True)
        for _, row in schedule.iterrows():
            if row["market_open"] <= now < row["market_close"]:
                if "break_start" in row and "break_end" in row and row["break_start"] <= now < row["break_end"]:
                    continue
                interrupted = any(k.startswith("interruption_start_") and row[k] <= now < row.get(k.replace("start", "end")) for k in row.index)
                if not interrupted:
                    return True
        return False
    except Exception:
        return None

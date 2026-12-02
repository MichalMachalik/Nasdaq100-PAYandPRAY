"""Model quantile, not a directional forecast or maximum drawdown."""
import math
from engine.core import config

RISK = config("rules")["risk"]


def calculate_downside_pct(volatility_pct, months):
    if not 8 <= volatility_pct <= 100 or months not in RISK["months"]:
        raise ValueError("Unsupported annual IV or period")
    sigma = volatility_pct / 100
    years = months / 12
    return 100 * (1 - math.exp(-0.5 * sigma * sigma * years + RISK["z25"] * sigma * math.sqrt(years)))

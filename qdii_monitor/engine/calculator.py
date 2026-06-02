from datetime import datetime

from qdii_monitor.data.models import PremiumResult


def calculate_premium(
    etf_code: str,
    etf_name: str,
    us_symbol: str,
    nav: float,
    nav_date,
    us_now: float,
    us_prev_close: float,
    etf_price: float,
) -> PremiumResult:
    _ensure_positive("nav", nav)
    _ensure_positive("us_now", us_now)
    _ensure_positive("us_prev_close", us_prev_close)
    _ensure_positive("etf_price", etf_price)

    us_change = (us_now - us_prev_close) / us_prev_close
    estimated_nav = nav * (1 + us_change)
    premium_rate = (etf_price - estimated_nav) / estimated_nav

    return PremiumResult(
        timestamp=datetime.now(),
        etf_code=etf_code,
        etf_name=etf_name,
        us_symbol=us_symbol,
        nav=nav,
        nav_date=nav_date,
        us_prev_close=us_prev_close,
        us_now=us_now,
        us_change=us_change,
        estimated_nav=estimated_nav,
        etf_price=etf_price,
        premium_rate=premium_rate,
    )


def _ensure_positive(name: str, value: float):
    if value is None or value <= 0:
        raise ValueError(f"{name} must be positive, got {value!r}")

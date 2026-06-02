from dataclasses import dataclass
from datetime import date, datetime


@dataclass(frozen=True)
class NavQuote:
    nav: float
    nav_date: date


@dataclass(frozen=True)
class EtfPriceQuote:
    price: float


@dataclass(frozen=True)
class UsQuote:
    current_price: float
    prev_close: float


@dataclass(frozen=True)
class PremiumResult:
    timestamp: datetime
    etf_code: str
    etf_name: str
    us_symbol: str
    nav: float
    nav_date: date
    us_prev_close: float
    us_now: float
    us_change: float
    estimated_nav: float
    etf_price: float
    premium_rate: float

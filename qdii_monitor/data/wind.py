import hashlib
from datetime import date

from qdii_monitor.data.models import EtfPriceQuote, NavQuote


class MockWindClient:
    NAVS = {
        "513500.SH": 1.423,
        "513100.SH": 1.186,
        "159941.SZ": 1.071,
    }
    PRICES = {
        "513500.SH": 1.458,
        "513100.SH": 1.212,
        "159941.SZ": 1.075,
    }

    def get_nav(self, wind_code: str) -> NavQuote:
        return NavQuote(nav=self.NAVS.get(wind_code, _mock_value(wind_code, 0.88, 2.95)), nav_date=date.today())

    def get_etf_price(self, wind_code: str) -> EtfPriceQuote:
        nav = self.NAVS.get(wind_code, _mock_value(wind_code, 0.88, 2.95))
        drift = _mock_value(wind_code + "price", -0.035, 0.065)
        return EtfPriceQuote(price=self.PRICES.get(wind_code, nav * (1 + drift)))


class WindClient:
    def __init__(self):
        from WindPy import w

        self._w = w
        if not self._w.isconnected():
            self._w.start()

    def get_nav(self, wind_code: str) -> NavQuote:
        response = self._w.wss(wind_code, "nav,nav_date")
        if response.ErrorCode != 0:
            raise RuntimeError(f"Wind NAV query failed: {response.ErrorCode}")
        return NavQuote(nav=float(response.Data[0][0]), nav_date=response.Data[1][0])

    def get_etf_price(self, wind_code: str) -> EtfPriceQuote:
        response = self._w.wsq(wind_code, "rt_bid1,rt_last")
        if response.ErrorCode != 0:
            raise RuntimeError(f"Wind price query failed: {response.ErrorCode}")
        bid = response.Data[0][0]
        last = response.Data[1][0]
        price = bid or last
        if price is None:
            raise RuntimeError(f"Wind price is empty for {wind_code}")
        return EtfPriceQuote(price=float(price))


def build_wind_client(use_mock: bool, config):
    if use_mock:
        return MockWindClient()
    return WindClient()


def _mock_value(seed: str, low: float, high: float) -> float:
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
    ratio = int(digest[:8], 16) / 0xFFFFFFFF
    return round(low + (high - low) * ratio, 4)

import hashlib

from qdii_monitor.data.models import UsQuote


class MockIBKRClient:
    QUOTES = {
        "SPY": UsQuote(current_price=532.40, prev_close=525.21),
        "QQQ": UsQuote(current_price=462.30, prev_close=456.12),
        "TLT": UsQuote(current_price=91.80, prev_close=91.25),
    }

    def get_us_quote(self, symbol: str) -> UsQuote:
        if symbol in self.QUOTES:
            return self.QUOTES[symbol]
        prev_close = _mock_value(symbol, 70, 520)
        change = _mock_value(symbol + "change", -0.018, 0.025)
        return UsQuote(current_price=round(prev_close * (1 + change), 2), prev_close=prev_close)


class IBKRClient:
    def __init__(self, host: str, port: int, client_id: int):
        from ib_insync import IB

        self._ib = IB()
        self._host = host
        self._port = port
        self._client_id = client_id
        self._connect()

    def _connect(self):
        if not self._ib.isConnected():
            self._ib.connect(self._host, self._port, clientId=self._client_id, timeout=10)

    def get_us_quote(self, symbol: str) -> UsQuote:
        from ib_insync import Stock

        self._connect()
        contract = Stock(symbol, "SMART", "USD")
        ticker = self._ib.reqMktData(contract, "", False, False)
        self._ib.sleep(2)
        current = _first_number(ticker.last, ticker.bid, ticker.ask, ticker.close)
        if current is None:
            raise RuntimeError(f"IBKR current price is empty for {symbol}")

        bars = self._ib.reqHistoricalData(
            contract,
            endDateTime="",
            durationStr="3 D",
            barSizeSetting="1 day",
            whatToShow="TRADES",
            useRTH=True,
            formatDate=1,
        )
        if not bars:
            raise RuntimeError(f"IBKR historical close is empty for {symbol}")
        return UsQuote(current_price=float(current), prev_close=float(bars[-1].close))


def _first_number(*values):
    for value in values:
        if value is not None and value == value and value > 0:
            return value
    return None


def build_ibkr_client(use_mock: bool, config):
    if use_mock:
        return MockIBKRClient()
    return IBKRClient(config.ibkr_host, config.ibkr_port, config.ibkr_client_id)


def _mock_value(seed: str, low: float, high: float) -> float:
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
    ratio = int(digest[:8], 16) / 0xFFFFFFFF
    return round(low + (high - low) * ratio, 2)

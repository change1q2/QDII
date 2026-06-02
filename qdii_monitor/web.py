import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from qdii_monitor.app import run_cycle


STATIC_DIR = Path(__file__).parent / "static"


class DashboardState:
    def __init__(self, config, wind_client, ibkr_client, csv_writer, alert_manager, logger, data_source):
        self.config = config
        self.wind_client = wind_client
        self.ibkr_client = ibkr_client
        self.csv_writer = csv_writer
        self.alert_manager = alert_manager
        self.logger = logger
        self.data_source = data_source
        self.latest = []

    def refresh(self):
        self.latest = run_cycle(
            self.config,
            self.wind_client,
            self.ibkr_client,
            self.csv_writer,
            self.alert_manager,
            self.logger,
        )
        return self.latest


def serve_dashboard(host, port, config, wind_client, ibkr_client, csv_writer, alert_manager, logger, data_source):
    state = DashboardState(config, wind_client, ibkr_client, csv_writer, alert_manager, logger, data_source)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            parsed = urlparse(self.path)
            if parsed.path == "/":
                self._send_static("index.html", "text/html; charset=utf-8")
            elif parsed.path == "/styles.css":
                self._send_static("styles.css", "text/css; charset=utf-8")
            elif parsed.path == "/app.js":
                self._send_static("app.js", "application/javascript; charset=utf-8")
            elif parsed.path == "/api/snapshot":
                self._send_json(_snapshot_payload(state.refresh(), state))
            elif parsed.path == "/api/history":
                self._send_json(_history_payload(config.history_dir))
            else:
                self.send_error(404)

        def log_message(self, fmt, *args):
            logger.info("web %s", fmt % args)

        def _send_static(self, filename, content_type):
            path = STATIC_DIR / filename
            if not path.exists():
                self.send_error(404)
                return
            data = path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _send_json(self, payload):
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer((host, port), Handler)
    logger.info("Dashboard running at http://%s:%s", host, port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        logger.info("Dashboard stopped")
    finally:
        server.server_close()


def _snapshot_payload(results, state):
    config = state.config
    threshold_by_code = {etf.code: etf.threshold for etf in config.etfs}
    etf_by_code = {etf.code: etf for etf in config.etfs}
    return {
        "title": "QDII-ETF 动态溢价率监控系统",
        "refresh_interval": config.refresh_interval,
        "data_source": state.data_source,
        "results": [
            {
                "timestamp": item.timestamp.isoformat(timespec="seconds"),
                "etf_code": item.etf_code,
                "etf_name": item.etf_name,
                "index": etf_by_code[item.etf_code].index,
                "asset_class": _asset_class(etf_by_code[item.etf_code].index),
                "title": etf_by_code[item.etf_code].title,
                "lof_limit": etf_by_code[item.etf_code].lof_limit,
                "position": etf_by_code[item.etf_code].position,
                "score": etf_by_code[item.etf_code].score,
                "us_symbol": item.us_symbol,
                "nav": item.nav,
                "nav_date": str(item.nav_date),
                "us_prev_close": item.us_prev_close,
                "us_now": item.us_now,
                "us_change": item.us_change,
                "estimated_nav": item.estimated_nav,
                "etf_price": item.etf_price,
                "premium_rate": item.premium_rate,
                "threshold": threshold_by_code.get(item.etf_code, 0.01),
            }
            for item in results
        ],
    }


def _history_payload(history_dir):
    rows = []
    for path in sorted(Path(history_dir).glob("premium_*.csv"))[-3:]:
        lines = path.read_text(encoding="utf-8-sig").splitlines()
        if len(lines) < 2:
            continue
        headers = lines[0].split(",")
        for line in lines[-120:]:
            values = line.split(",")
            if len(values) == len(headers):
                rows.append(dict(zip(headers, values)))
    return {"rows": rows[-180:]}


def _asset_class(index_name: str) -> str:
    commodity_keywords = ("大宗", "原油", "黄金", "贵金属", "白银", "豆粕", "油气", "能源")
    bond_keywords = ("债", "美元债")
    if any(keyword in index_name for keyword in commodity_keywords):
        return "商品类"
    if any(keyword in index_name for keyword in bond_keywords):
        return "债权类"
    return "权益类"

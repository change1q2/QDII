import argparse
import signal
import time
from pathlib import Path

from qdii_monitor.alerts import AlertManager
from qdii_monitor.config import load_config
from qdii_monitor.data.ibkr import build_ibkr_client
from qdii_monitor.data.wind import build_wind_client
from qdii_monitor.engine.calculator import calculate_premium
from qdii_monitor.output.csv_writer import CsvWriter
from qdii_monitor.output.logger import setup_logger


def parse_args():
    parser = argparse.ArgumentParser(description="QDII-ETF 动态溢价率监控系统")
    parser.add_argument("--config", default="config.yaml", help="Path to config file")
    parser.add_argument("--once", action="store_true", help="Run one refresh cycle and exit")
    parser.add_argument("--mock", action="store_true", help="Use local mock market data")
    parser.add_argument("--web", action="store_true", help="Start local web dashboard")
    parser.add_argument("--host", default="127.0.0.1", help="Dashboard host")
    parser.add_argument("--port", type=int, default=8000, help="Dashboard port")
    return parser.parse_args()


def run_cycle(config, wind_client, ibkr_client, csv_writer, alert_manager, logger):
    results = []
    for etf in config.etfs:
        try:
            nav_quote = wind_client.get_nav(etf.wind_code)
            etf_quote = wind_client.get_etf_price(etf.wind_code)
            us_quote = ibkr_client.get_us_quote(etf.us_symbol)

            result = calculate_premium(
                etf_code=etf.code,
                etf_name=etf.name,
                us_symbol=etf.us_symbol,
                nav=nav_quote.nav,
                nav_date=nav_quote.nav_date,
                us_now=us_quote.current_price,
                us_prev_close=us_quote.prev_close,
                etf_price=etf_quote.price,
            )

            results.append(result)
            csv_writer.append(result)
            alert_manager.check_and_send(etf, result)

            logger.info(
                "%s %s NAV %.4f US %.2f%% estimated %.4f price %.4f premium %.2f%%",
                result.etf_code,
                result.etf_name,
                result.nav,
                result.us_change * 100,
                result.estimated_nav,
                result.etf_price,
                result.premium_rate * 100,
            )
        except Exception as exc:
            logger.exception("ETF %s refresh failed: %s", etf.code, exc)
    return results


def main():
    args = parse_args()
    config = load_config(Path(args.config))
    logger = setup_logger(config.log_level)
    stop_requested = False

    def request_stop(_signum, _frame):
        nonlocal stop_requested
        stop_requested = True
        logger.info("Shutdown requested, finishing current cycle")

    signal.signal(signal.SIGINT, request_stop)

    use_mock = args.mock or config.data_source == "mock"
    wind_client = build_wind_client(use_mock=use_mock, config=config)
    ibkr_client = build_ibkr_client(use_mock=use_mock, config=config)
    csv_writer = CsvWriter(config.history_dir)
    alert_manager = AlertManager(config.alert)

    if args.web:
        from qdii_monitor.web import serve_dashboard

        serve_dashboard(
            host=args.host,
            port=args.port,
            config=config,
            wind_client=wind_client,
            ibkr_client=ibkr_client,
            csv_writer=csv_writer,
            alert_manager=alert_manager,
            logger=logger,
            data_source="mock" if use_mock else "live",
        )
        return

    logger.info("QDII monitor started with %d ETF(s), source=%s", len(config.etfs), "mock" if use_mock else "live")

    while not stop_requested:
        run_cycle(config, wind_client, ibkr_client, csv_writer, alert_manager, logger)
        if args.once:
            break
        time.sleep(config.refresh_interval)

    logger.info("QDII monitor stopped")

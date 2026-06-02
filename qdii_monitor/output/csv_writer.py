import csv
from pathlib import Path


class CsvWriter:
    FIELDNAMES = [
        "timestamp",
        "etf_code",
        "etf_name",
        "us_symbol",
        "nav",
        "nav_date",
        "us_prev_close",
        "us_now",
        "us_change",
        "estimated_nav",
        "etf_price",
        "premium_rate",
    ]

    def __init__(self, history_dir: Path):
        self.history_dir = history_dir
        self.history_dir.mkdir(parents=True, exist_ok=True)

    def append(self, result):
        file_path = self.history_dir / f"premium_{result.timestamp:%Y-%m}.csv"
        exists = file_path.exists()
        with file_path.open("a", newline="", encoding="utf-8-sig") as handle:
            writer = csv.DictWriter(handle, fieldnames=self.FIELDNAMES)
            if not exists:
                writer.writeheader()
            writer.writerow(
                {
                    "timestamp": result.timestamp.isoformat(timespec="seconds"),
                    "etf_code": result.etf_code,
                    "etf_name": result.etf_name,
                    "us_symbol": result.us_symbol,
                    "nav": f"{result.nav:.6f}",
                    "nav_date": result.nav_date,
                    "us_prev_close": f"{result.us_prev_close:.6f}",
                    "us_now": f"{result.us_now:.6f}",
                    "us_change": f"{result.us_change:.8f}",
                    "estimated_nav": f"{result.estimated_nav:.6f}",
                    "etf_price": f"{result.etf_price:.6f}",
                    "premium_rate": f"{result.premium_rate:.8f}",
                }
            )

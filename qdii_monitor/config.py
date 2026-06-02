from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class EtfConfig:
    code: str
    wind_code: str
    us_symbol: str
    name: str
    index: str
    title: str
    lof_limit: float
    position: float
    score: float
    threshold: float


@dataclass(frozen=True)
class AlertConfig:
    enabled: bool
    webhook_url: str | None
    cooldown_seconds: int


@dataclass(frozen=True)
class AppConfig:
    etfs: list[EtfConfig]
    refresh_interval: int
    log_level: str
    data_source: str
    history_dir: Path
    alert: AlertConfig
    ibkr_host: str
    ibkr_port: int
    ibkr_client_id: int


def load_config(path: Path) -> AppConfig:
    raw = _load_raw_config(path)
    etfs = []
    for code, item in raw.get("etfs", {}).items():
        etfs.append(
            EtfConfig(
                code=str(code),
                wind_code=str(item["wind_code"]),
                us_symbol=str(item["us_symbol"]),
                name=str(item.get("name", code)),
                index=str(item.get("index", item.get("name", code))),
                title=str(item.get("title", item.get("name", code))),
                lof_limit=float(item.get("lof_limit", 0)),
                position=float(item.get("position", 0)),
                score=float(item.get("score", 0)),
                threshold=float(item.get("threshold", raw.get("default_threshold", 0.01))),
            )
        )
    if not etfs:
        raise ValueError("config.yaml must contain at least one ETF under etfs")

    alert = raw.get("alert", {})
    ibkr = raw.get("ibkr", {})
    return AppConfig(
        etfs=etfs,
        refresh_interval=int(raw.get("refresh_interval", 30)),
        log_level=str(raw.get("log_level", "INFO")).upper(),
        data_source=str(raw.get("data_source", "mock")).lower(),
        history_dir=Path(raw.get("history_dir", "data_history")),
        alert=AlertConfig(
            enabled=bool(alert.get("enabled", False)),
            webhook_url=alert.get("webhook_url") or None,
            cooldown_seconds=int(alert.get("cooldown_seconds", 300)),
        ),
        ibkr_host=str(ibkr.get("host", "127.0.0.1")),
        ibkr_port=int(ibkr.get("port", 7497)),
        ibkr_client_id=int(ibkr.get("client_id", 11)),
    )


def _load_raw_config(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise FileNotFoundError(f"Config file not found: {path}")
    text = path.read_text(encoding="utf-8")
    try:
        import yaml

        data = yaml.safe_load(text)
        return data or {}
    except ImportError:
        return _parse_small_yaml(text)


def _parse_small_yaml(text: str) -> dict[str, Any]:
    root: dict[str, Any] = {}
    stack: list[tuple[int, dict[str, Any]]] = [(-1, root)]

    for raw_line in text.splitlines():
        if not raw_line.strip() or raw_line.lstrip().startswith("#"):
            continue
        indent = len(raw_line) - len(raw_line.lstrip(" "))
        key, _, value = raw_line.strip().partition(":")
        if not key:
            continue
        while stack and indent <= stack[-1][0]:
            stack.pop()
        current = stack[-1][1]
        if value.strip() == "":
            child: dict[str, Any] = {}
            current[key] = child
            stack.append((indent, child))
        else:
            current[key] = _parse_scalar(value.strip())
    return root


def _parse_scalar(value: str) -> Any:
    value = value.strip().strip('"').strip("'")
    lowered = value.lower()
    if lowered in {"true", "false"}:
        return lowered == "true"
    if lowered in {"null", "none", "~"}:
        return None
    try:
        if "." in value:
            return float(value)
        return int(value)
    except ValueError:
        return value

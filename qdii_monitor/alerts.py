import json
import time
from urllib import request


class AlertManager:
    def __init__(self, config):
        self.config = config
        self.last_sent_at: dict[str, float] = {}

    def check_and_send(self, etf, result):
        if not self.config.enabled:
            return
        if abs(result.premium_rate) < etf.threshold:
            return

        now = time.time()
        last_sent = self.last_sent_at.get(etf.code, 0)
        if now - last_sent < self.config.cooldown_seconds:
            return

        self._send(
            {
                "etf_code": result.etf_code,
                "etf_name": result.etf_name,
                "premium_rate": result.premium_rate,
                "threshold": etf.threshold,
                "timestamp": result.timestamp.isoformat(timespec="seconds"),
                "message": f"{result.etf_name} premium {result.premium_rate * 100:.2f}% exceeded threshold",
            }
        )
        self.last_sent_at[etf.code] = now

    def _send(self, payload):
        if not self.config.webhook_url:
            return
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = request.Request(
            self.config.webhook_url,
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with request.urlopen(req, timeout=10) as response:
            response.read()

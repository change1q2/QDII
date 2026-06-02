import unittest
from datetime import date

from qdii_monitor.engine.calculator import calculate_premium


class CalculatorTest(unittest.TestCase):
    def test_calculate_premium(self):
        result = calculate_premium(
            etf_code="513500",
            etf_name="标普500ETF",
            us_symbol="SPY",
            nav=1.0,
            nav_date=date(2026, 6, 1),
            us_now=110.0,
            us_prev_close=100.0,
            etf_price=1.155,
        )

        self.assertAlmostEqual(result.us_change, 0.1)
        self.assertAlmostEqual(result.estimated_nav, 1.1)
        self.assertAlmostEqual(result.premium_rate, 0.05)

    def test_rejects_non_positive_prices(self):
        with self.assertRaises(ValueError):
            calculate_premium(
                etf_code="513500",
                etf_name="标普500ETF",
                us_symbol="SPY",
                nav=0,
                nav_date=date(2026, 6, 1),
                us_now=110.0,
                us_prev_close=100.0,
                etf_price=1.155,
            )


if __name__ == "__main__":
    unittest.main()

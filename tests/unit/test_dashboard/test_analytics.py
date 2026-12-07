"""Unit tests for pure quantitative analytics builders (Trade Log, Heatmap, Comparator)."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from src.dashboard.analytics import (
    MAX_COMPARISON_ITEMS,
    compute_monthly_returns,
    compute_return_distribution,
    extract_trade_log,
    run_comparison,
)
from src.dashboard.exceptions import DashboardConfigurationError
from src.dashboard.models import DashboardParameters
from src.dashboard.service import DashboardService
from src.data.interfaces import IDataProvider


class _MultiAssetFakeProvider(IDataProvider):
    """Deterministic multi-ticker in-memory OHLCV provider for analytics tests."""

    def __init__(self, frames: dict[str, pd.DataFrame]) -> None:
        self._frames = frames

    def fetch_ohlcv(
        self,
        ticker: str,
        start_date: str | None = None,
        end_date: str | None = None,
        period: str | None = "1y",
        interval: str = "1d",
    ) -> pd.DataFrame:
        return self._frames[ticker].copy()


def _make_cycle_ohlcv(
    bars: int = 120,
    *,
    start: str = "2024-01-02",
    scale: float = 1.0,
) -> pd.DataFrame:
    """Create a realistic multi-swing OHLCV DataFrame triggering EMA entries and exits."""
    dates = pd.date_range(start, periods=bars, freq="B")
    seg = bars // 4
    p1 = np.linspace(38.0, 30.0, seg) * scale
    p2 = np.linspace(30.5, 48.0, seg) * scale
    p3 = np.linspace(47.5, 34.0, seg) * scale
    p4 = np.linspace(34.5, 45.0, bars - 3 * seg) * scale
    close = np.concatenate([p1, p2, p3, p4])
    return pd.DataFrame(
        {
            "Open": close * 0.996,
            "High": close * 1.012,
            "Low": close * 0.988,
            "Close": close,
            "Volume": np.full(bars, 2_000_000.0),
        },
        index=dates,
    )


def test_ac01_extract_trade_log_reconstructs_closed_and_open_trades() -> None:
    """Verify extract_trade_log captures round-trip PnL, B3 fees, exit reasons, and summary."""
    df = _make_cycle_ohlcv(120)
    service = DashboardService(data_provider=_MultiAssetFakeProvider({"ITUB4.SA": df}))
    params = DashboardParameters(
        ticker="ITUB4.SA",
        fast_period=5,
        slow_period=12,
        initial_capital=100.0,
        allow_min_lot_override=True,
        max_risk_per_trade_pct=0.50,
    )
    snapshot = service.run_analysis(params)

    trades, summary = extract_trade_log(snapshot.paper_report)

    assert len(trades) >= 1
    assert summary.total_trades == len(trades)
    assert summary.closed_trades + summary.open_trades == len(trades)
    assert summary.total_b3_fees > 0.0
    for idx, tr in enumerate(trades, start=1):
        assert tr.trade_id == idx
        assert tr.shares >= 1
        assert tr.entry_price > 0.0
        assert tr.exit_price > 0.0
        assert tr.b3_fees >= 0.0
        assert tr.exit_reason in {
            "SIGNAL_EXIT",
            "STOP_LOSS",
            "TRAILING_STOP",
            "KILL_SWITCH_HALT",
            "OPEN",
        }


def test_ac01_extract_trade_log_handles_zero_trades_cleanly() -> None:
    """Verify strict R$ 100 / 2% risk with high share price produces empty trade log without NaN."""
    df = _make_cycle_ohlcv(80, scale=2.5)
    service = DashboardService(data_provider=_MultiAssetFakeProvider({"VALE3.SA": df}))
    params = DashboardParameters(
        ticker="VALE3.SA",
        fast_period=5,
        slow_period=12,
        initial_capital=100.0,
        max_risk_per_trade_pct=0.02,
        allow_min_lot_override=False,
    )
    snapshot = service.run_analysis(params)

    trades, summary = extract_trade_log(snapshot.paper_report)

    assert trades == []
    assert summary.total_trades == 0
    assert summary.win_rate_pct == 0.0
    assert summary.expectancy_brl == 0.0


def test_ac02_compute_monthly_returns_matrix_handles_partial_and_multi_year() -> None:
    """Verify Year x Month heatmap sets None for missing months and computes YTD accurately."""
    dates = pd.date_range("2024-11-01", "2025-02-28", freq="B")
    equity = pd.Series(np.linspace(1.0, 1.25, len(dates)), index=dates)

    matrix = compute_monthly_returns(equity)

    assert matrix.years == [2024, 2025]
    assert len(matrix.rows) == 2
    row_2024 = matrix.rows[0]
    assert row_2024["year"] == 2024
    assert row_2024["1"] is None
    assert row_2024["10"] is None
    assert isinstance(row_2024["11"], float)
    assert isinstance(row_2024["12"], float)
    assert isinstance(row_2024["ytd"], float)
    assert row_2024["ytd"] > 0.0

    row_2025 = matrix.rows[1]
    assert row_2025["year"] == 2025
    assert isinstance(row_2025["1"], float)
    assert isinstance(row_2025["2"], float)
    assert row_2025["3"] is None


def test_ac02_compute_return_distribution_handles_normal_and_flat_series() -> None:
    """Verify return distribution produces finite bins and handles flat zero-return series."""
    dates = pd.date_range("2024-01-02", periods=60, freq="B")
    rng = np.random.default_rng(42)
    rets = pd.Series(rng.normal(0.001, 0.015, size=60), index=dates)

    dist = compute_return_distribution(rets, num_bins=10)
    assert len(dist.bins) == 10
    assert sum(int(b["count"]) for b in dist.bins) == 60
    assert dist.best_day_pct > dist.worst_day_pct
    assert dist.std_pct > 0.0

    flat = pd.Series(np.zeros(20), index=dates[:20])
    flat_dist = compute_return_distribution(flat)
    assert len(flat_dist.bins) == 1
    assert flat_dist.bins[0]["count"] == 20
    assert flat_dist.mean_pct == 0.0
    assert flat_dist.std_pct == 0.0


def test_ac03_run_comparison_multi_asset_and_multi_ema_and_bounds() -> None:
    """Verify run_comparison supports assets and ema_pairs modes and enforces <= 8 limit."""
    frames = {
        "ITUB4.SA": _make_cycle_ohlcv(100, scale=1.0),
        "PETR4.SA": _make_cycle_ohlcv(100, scale=0.8),
        "WEGE3.SA": _make_cycle_ohlcv(100, scale=1.2),
    }
    service = DashboardService(data_provider=_MultiAssetFakeProvider(frames))
    base = DashboardParameters(
        ticker="ITUB4.SA",
        fast_period=5,
        slow_period=12,
        allow_min_lot_override=True,
        max_risk_per_trade_pct=0.50,
    )

    asset_res = run_comparison(
        service,
        base,
        mode="assets",
        tickers=["ITUB4.SA", "PETR4.SA", "WEGE3.SA"],
    )
    assert asset_res.mode == "assets"
    assert len(asset_res.items) == 3
    assert all(len(item.normalized_equity) > 10 for item in asset_res.items)
    assert all(
        item.normalized_equity[0]["value"] == pytest.approx(100.0)
        for item in asset_res.items
    )

    ema_res = run_comparison(
        service,
        base,
        mode="ema_pairs",
        ema_pairs=[(5, 12), (9, 21)],
    )
    assert ema_res.mode == "ema_pairs"
    assert len(ema_res.items) == 2
    assert {item.label for item in ema_res.items} == {"EMA 5/12", "EMA 9/21"}

    with pytest.raises(DashboardConfigurationError, match="between 1 and"):
        run_comparison(
            service,
            base,
            mode="assets",
            tickers=[f"T{i}.SA" for i in range(MAX_COMPARISON_ITEMS + 1)],
        )

    with pytest.raises(DashboardConfigurationError, match="mode"):
        run_comparison(service, base, mode="invalid", tickers=["ITUB4.SA"])

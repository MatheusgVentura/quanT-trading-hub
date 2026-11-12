"""End-to-end zero-network integration tests for Phase 6 quantitative dashboard."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from src.dashboard.charts import (
    build_capital_allocation_figure,
    build_drawdown_figure,
    build_equity_comparison_figure,
    build_price_ema_figure,
)
from src.dashboard.components import (
    build_receipts_dataframe,
    build_snapshot_json_bytes,
)
from src.dashboard.models import (
    DashboardParameters,
    DashboardSnapshot,
    RiskTelemetrySnapshot,
)
from src.dashboard.service import (
    DashboardService,
    load_ledger_json,
    telemetry_from_ledger,
)
from src.data.interfaces import IDataProvider
from src.execution.models import ExecutionConfig, format_b3_execution_symbol
from src.execution.paper_broker import SimulatedPaperBroker
from src.execution.runner import PaperTradingRunner
from src.risk.manager import RiskManager
from src.risk.models import HaltReason, RiskConfig, RiskStatus
from src.strategies.ema_crossover import EMACrossoverStrategy

B3_PRESET_TICKERS = ("ITUB4.SA", "PETR4.SA", "VALE3.SA", "WEGE3.SA")

_BASE_PRICES: dict[str, float] = {
    "ITUB4.SA": 31.0,
    "PETR4.SA": 34.0,
    "VALE3.SA": 62.0,
    "WEGE3.SA": 41.0,
}


def _build_b3_synthetic_ohlcv(
    ticker: str,
    *,
    bars: int = 160,
    crash_tail: bool = False,
) -> pd.DataFrame:
    """Generate deterministic multi-regime B3 OHLCV bars without network access."""
    dates = pd.date_range("2024-01-02", periods=bars, freq="B")
    anchor = _BASE_PRICES.get(ticker, 30.0)

    seg1 = np.linspace(anchor, anchor * 0.84, bars // 4)
    seg2 = np.linspace(anchor * 0.85, anchor * 1.24, bars // 3)
    seg3_len = bars - len(seg1) - len(seg2)
    if crash_tail:
        seg3 = np.linspace(anchor * 1.23, anchor * 0.80, seg3_len)
    else:
        seg3 = np.linspace(anchor * 1.23, anchor * 0.96, seg3_len // 2)
        seg4 = np.linspace(anchor * 0.97, anchor * 1.18, seg3_len - len(seg3))
        seg3 = np.concatenate([seg3, seg4])

    close = np.concatenate([seg1, seg2, seg3])
    return pd.DataFrame(
        {
            "Open": close * 0.996,
            "High": close * 1.014,
            "Low": close * 0.986,
            "Close": close,
            "Volume": np.full(bars, 2_250_000.0),
        },
        index=dates,
    )


class _OfflineB3DataProvider(IDataProvider):
    """Offline IDataProvider returning deterministic B3 series for integration checks."""

    def __init__(self, *, crash_tail: bool = False) -> None:
        self._crash_tail = crash_tail
        self.requested_tickers: list[str] = []

    def fetch_ohlcv(
        self,
        ticker: str,
        start_date: str | None = None,
        end_date: str | None = None,
        period: str | None = "1y",
        interval: str = "1d",
    ) -> pd.DataFrame:
        self.requested_tickers.append(ticker)
        return _build_b3_synthetic_ohlcv(ticker, crash_tail=self._crash_tail)


def _forbid_network_download(*args: Any, **kwargs: Any) -> Any:
    """Fail immediately if any test path attempts live yfinance network access."""
    raise AssertionError("Live network calls are forbidden in integration tests.")


@pytest.mark.parametrize("ticker", B3_PRESET_TICKERS)
def test_ac02_ac05_ac06_ac07_ac11_full_b3_dashboard_pipeline_no_network(
    monkeypatch: pytest.MonkeyPatch,
    ticker: str,
) -> None:
    """Execute Data -> Strategy -> Risk -> Paper -> Charts end-to-end without network."""
    monkeypatch.setattr("yfinance.download", _forbid_network_download)

    provider = _OfflineB3DataProvider()
    service = DashboardService(data_provider=provider)
    params = DashboardParameters(
        ticker=ticker,
        period="1y",
        fast_period=5,
        slow_period=15,
        initial_capital=100.0,
        b3_fee_pct=0.0003,
        allow_min_lot_override=True,
    )

    snapshot = service.run_analysis(params)

    assert isinstance(snapshot, DashboardSnapshot)
    assert provider.requested_tickers == [ticker]
    assert {"EMA_Fast", "EMA_Slow", "Signal"}.issubset(
        snapshot.ohlcv_with_indicators.columns
    )
    assert (
        snapshot.comparison_report.net_return_pct
        <= snapshot.comparison_report.gross_return_pct + 1e-9
    )
    assert snapshot.paper_report.initial_cash == pytest.approx(100.0)
    assert snapshot.paper_report.filled_orders >= 1
    assert snapshot.telemetry.execution_symbol == format_b3_execution_symbol(
        ticker, shares=1, use_fractional_suffix=True
    )
    assert snapshot.telemetry.total_equity == pytest.approx(
        snapshot.paper_report.final_equity
    )

    # AC05: Candlestick + Fast/Slow EMAs + trade markers
    price_fig = build_price_ema_figure(
        snapshot.ohlcv_with_indicators,
        trade_markers=snapshot.trade_markers,
        ticker=ticker,
        fast_period=params.fast_period,
        slow_period=params.slow_period,
    )
    price_names = {trace.name for trace in price_fig.data}
    assert f"Candles ({ticker})" in price_names
    assert f"EMA Rápida ({params.fast_period})" in price_names
    assert f"EMA Lenta ({params.slow_period})" in price_names

    # AC06: Multi-curve equity comparison & underwater drawdown with -10% threshold
    eq_fig = build_equity_comparison_figure(
        snapshot.net_backtest.equity_curve,
        risk_equity_curve=snapshot.risk_adjusted_backtest.equity_curve,
        initial_capital=params.initial_capital,
        ticker=ticker,
    )
    eq_names = {trace.name for trace in eq_fig.data}
    assert "Estratégia Líquida (B3 0,03%)" in eq_names
    assert "Estratégia Bruta (Sem Taxas)" in eq_names
    assert "Com Gestão de Risco (Stops + Kill-Switch)" in eq_names
    assert f"Buy & Hold ({ticker})" in eq_names

    dd_fig = build_drawdown_figure(
        snapshot.net_backtest.equity_curve,
        risk_equity_curve=snapshot.risk_adjusted_backtest.equity_curve,
        kill_switch_drawdown_pct=params.max_drawdown_pct,
        drawdown_in_pct=False,
        ticker=ticker,
    )
    assert any(
        getattr(shape, "y0", None) == pytest.approx(-10.0)
        for shape in dd_fig.layout.shapes
    )

    # AC07: Residual cash + fractional custody capital allocation
    alloc_fig = build_capital_allocation_figure(
        snapshot.paper_report.equity_curve,
        ticker=ticker,
        execution_symbol=snapshot.telemetry.execution_symbol,
    )
    alloc_names = {trace.name for trace in alloc_fig.data}
    assert "Caixa Residual (R$)" in alloc_names
    assert f"Custódia {snapshot.telemetry.execution_symbol} (R$)" in alloc_names
    assert "Patrimônio Total (MTM)" in alloc_names

    # Ensure Plotly JSON serialization succeeds without malformed NaN failures
    for fig in (price_fig, eq_fig, dd_fig, alloc_fig):
        serialized = fig.to_json()
        assert len(serialized) > 100


def test_ac08_ac11_phase5_ledger_round_trip_to_dashboard_charts_and_telemetry(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """Round-trip Phase 5 JSON ledger on disk and exported snapshot bytes into telemetry/charts."""
    monkeypatch.setattr("yfinance.download", _forbid_network_download)

    ohlcv = _build_b3_synthetic_ohlcv("PETR4.SA", bars=120)
    exec_cfg = ExecutionConfig(
        initial_cash=100.0,
        b3_fee_pct=0.0003,
        brokerage_fee=0.0,
        use_fractional_suffix=True,
    )
    risk_cfg = RiskConfig(
        initial_capital=100.0,
        allow_min_lot_override=True,
        max_risk_per_trade_pct=0.50,
    )
    ledger_path = tmp_path / "petr4_phase5_ledger.json"

    runner = PaperTradingRunner(
        broker=SimulatedPaperBroker(config=exec_cfg),
        risk_manager=RiskManager(config=risk_cfg),
        config=exec_cfg,
        ledger_path=ledger_path,
    )
    report = runner.run_simulation(
        ohlcv_df=ohlcv,
        strategy=EMACrossoverStrategy(fast_period=5, slow_period=12),
        ticker="PETR4.SA",
        latency_ms=30.0,
    )
    assert ledger_path.exists()

    loaded = load_ledger_json(ledger_path, allowed_dir=tmp_path)
    assert loaded.ticker == "PETR4.SA"
    assert loaded.initial_cash == pytest.approx(report.initial_cash)
    assert loaded.final_cash == pytest.approx(report.final_cash)
    assert loaded.final_equity == pytest.approx(report.final_equity)
    assert loaded.total_fees_paid == pytest.approx(report.total_fees_paid)
    assert loaded.filled_orders == report.filled_orders
    assert len(loaded.equity_curve) == len(report.equity_curve)

    telemetry = telemetry_from_ledger(loaded)
    assert isinstance(telemetry, RiskTelemetrySnapshot)
    assert telemetry.execution_symbol == "PETR4F"
    assert telemetry.total_equity == pytest.approx(report.final_equity)

    eq_fig = build_equity_comparison_figure(
        loaded.equity_curve,
        initial_capital=loaded.initial_cash,
        ticker=loaded.ticker,
    )
    dd_fig = build_drawdown_figure(
        loaded.equity_curve,
        drawdown_in_pct=True,
        ticker=loaded.ticker,
    )
    alloc_fig = build_capital_allocation_figure(
        loaded.equity_curve,
        ticker=loaded.ticker,
        execution_symbol=telemetry.execution_symbol,
    )
    assert len(eq_fig.data) >= 2
    assert len(dd_fig.data) >= 1
    assert len(alloc_fig.data) >= 3

    # Also validate DashboardSnapshot export bytes -> load_ledger_json round-trip
    service = DashboardService(data_provider=_OfflineB3DataProvider())
    snapshot = service.run_analysis(
        DashboardParameters(
            ticker="PETR4.SA",
            fast_period=5,
            slow_period=12,
            allow_min_lot_override=True,
        )
    )
    exported_bytes = build_snapshot_json_bytes(snapshot)
    decoded_dict = json.loads(exported_bytes.decode("utf-8"))
    assert decoded_dict["schema_version"] == 1
    reloaded_from_export = load_ledger_json(
        exported_bytes, source_name="exported_snapshot.json"
    )
    assert reloaded_from_export.final_equity == pytest.approx(
        snapshot.paper_report.final_equity
    )
    receipts_df = build_receipts_dataframe(snapshot.paper_report.receipts)
    assert len(receipts_df) == len(snapshot.paper_report.receipts)


def test_ac02_ac07_ac11_strict_risk_vs_educational_override_integration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Compare strict 2% sizing vs 1 fractional lot educational override on high-price VALE3."""
    monkeypatch.setattr("yfinance.download", _forbid_network_download)

    service = DashboardService(data_provider=_OfflineB3DataProvider())

    strict_snap = service.run_analysis(
        DashboardParameters(
            ticker="VALE3.SA",
            fast_period=5,
            slow_period=12,
            initial_capital=100.0,
            max_risk_per_trade_pct=0.02,
            allow_min_lot_override=False,
        )
    )
    assert strict_snap.paper_report.filled_orders == 0
    assert strict_snap.paper_report.final_cash == pytest.approx(100.0)
    assert strict_snap.telemetry.open_shares == 0

    edu_snap = service.run_analysis(
        DashboardParameters(
            ticker="VALE3.SA",
            fast_period=5,
            slow_period=12,
            initial_capital=100.0,
            max_risk_per_trade_pct=0.02,
            allow_min_lot_override=True,
        )
    )
    assert edu_snap.paper_report.filled_orders >= 1
    assert edu_snap.paper_report.total_fees_paid > 0.0
    assert edu_snap.telemetry.execution_symbol == "VALE3F"


def test_ac05_ac06_ac08_end_to_end_halt_scenario_latency_and_drawdown(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify HALT telemetry, markers, and chart safety when latency exceeds Kill-Switch ceiling."""
    monkeypatch.setattr("yfinance.download", _forbid_network_download)

    service = DashboardService(data_provider=_OfflineB3DataProvider(crash_tail=True))
    params = DashboardParameters(
        ticker="ITUB4.SA",
        fast_period=5,
        slow_period=12,
        initial_capital=100.0,
        allow_min_lot_override=True,
        max_latency_ms=500.0,
        simulated_latency_ms=680.0,
    )
    snapshot = service.run_analysis(params)

    assert snapshot.telemetry.kill_switch_status == RiskStatus.HALTED
    assert snapshot.telemetry.halt_reason == HaltReason.LATENCY_LIMIT
    assert snapshot.telemetry.observed_latency_ms == pytest.approx(680.0)

    price_fig = build_price_ema_figure(
        snapshot.ohlcv_with_indicators,
        trade_markers=snapshot.trade_markers,
        ticker=params.ticker,
        fast_period=params.fast_period,
        slow_period=params.slow_period,
    )
    dd_fig = build_drawdown_figure(
        snapshot.paper_report.equity_curve,
        kill_switch_drawdown_pct=params.max_drawdown_pct,
        drawdown_in_pct=True,
        ticker=params.ticker,
    )
    assert len(price_fig.data) >= 3
    assert len(dd_fig.data) >= 1

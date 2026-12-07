"""Offline FastAPI TestClient tests for Quant Terminal API routes (AC04, AC11)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from src.api.app import create_app
from src.dashboard.models import MAX_LEDGER_BYTES
from src.data.exceptions import DataDownloadError, TickerNotFoundError
from src.data.interfaces import IDataProvider
from src.execution.models import ExecutionConfig
from src.execution.paper_broker import SimulatedPaperBroker
from src.execution.runner import PaperTradingRunner
from src.risk.manager import RiskManager
from src.risk.models import RiskConfig
from src.strategies.ema_crossover import EMACrossoverStrategy


class _FakeProvider(IDataProvider):
    """Offline multi-ticker OHLCV provider for FastAPI route tests."""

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
        if ticker == "BOOM.SA":
            raise DataDownloadError("Simulated upstream timeout")
        if ticker not in self._frames:
            raise TickerNotFoundError(f"Ticker '{ticker}' not found")
        return self._frames[ticker].copy()


def _make_ohlcv(bars: int = 110, scale: float = 1.0) -> pd.DataFrame:
    dates = pd.date_range("2024-01-02", periods=bars, freq="B")
    seg = bars // 3
    p1 = np.linspace(38.0, 31.0, seg) * scale
    p2 = np.linspace(31.5, 47.0, seg) * scale
    p3 = np.linspace(46.5, 36.0, bars - 2 * seg) * scale
    close = np.concatenate([p1, p2, p3])
    return pd.DataFrame(
        {
            "Open": close * 0.995,
            "High": close * 1.015,
            "Low": close * 0.985,
            "Close": close,
            "Volume": np.full(bars, 1_500_000.0),
        },
        index=dates,
    )


def _make_client() -> TestClient:
    provider = _FakeProvider(
        {
            "ITUB4.SA": _make_ohlcv(110, scale=1.0),
            "PETR4.SA": _make_ohlcv(110, scale=0.85),
            "WEGE3.SA": _make_ohlcv(110, scale=1.15),
        }
    )
    return TestClient(
        create_app(data_provider=provider, frontend_dist=Path("/nonexistent"))
    )


def test_ac04_health_and_presets_endpoints() -> None:
    """Verify GET /api/health and GET /api/presets return expected payloads."""
    client = _make_client()

    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    presets_resp = client.get("/api/presets")
    assert presets_resp.status_code == 200
    body = presets_resp.json()
    assert len(body["assets"]) == 4
    assert body["assets"][0]["ticker"] == "ITUB4.SA"
    assert "3y" in body["periods"]


def test_ac04_analyze_returns_full_rfc8259_json_without_nan() -> None:
    """Verify POST /api/analyze returns candles, KPIs, trade log, heatmap, and valid JSON."""
    client = _make_client()
    resp = client.post(
        "/api/analyze",
        json={
            "ticker": "itub4.sa",
            "period": "3y",
            "fast_period": 5,
            "slow_period": 12,
            "initial_capital": 100.0,
            "allow_min_lot_override": True,
            "max_risk_per_trade_pct": 0.50,
        },
    )
    assert resp.status_code == 200
    # Strict JSON check: ensure no NaN/Infinity literals exist in raw response text
    parsed = json.loads(resp.text)
    assert parsed["meta"]["ticker"] == "ITUB4.SA"
    assert len(parsed["candles"]) == 110
    assert parsed["candles"][0]["ema_fast"] is None
    assert parsed["candles"][-1]["ema_fast"] is not None
    assert "risk_managed" in parsed["kpis"]
    assert "baseline" in parsed["kpis"]
    assert "paper" in parsed["kpis"]
    assert len(parsed["trade_log"]) >= 1
    assert len(parsed["monthly_returns"]["years"]) >= 1
    assert len(parsed["return_distribution"]["bins"]) >= 1


def test_ac04_analyze_maps_domain_errors_to_clean_http_statuses() -> None:
    """Verify invalid config, missing ticker, and download errors return 422/404/502."""
    client = _make_client()

    bad_ema = client.post(
        "/api/analyze",
        json={"ticker": "ITUB4.SA", "fast_period": 21, "slow_period": 9},
    )
    assert bad_ema.status_code == 422

    missing = client.post("/api/analyze", json={"ticker": "UNKNOWN4.SA"})
    assert missing.status_code == 404

    upstream = client.post("/api/analyze", json={"ticker": "BOOM.SA"})
    assert upstream.status_code == 502


def test_ac04_compare_assets_and_ema_pairs_and_limit() -> None:
    """Verify POST /api/compare supports both modes and rejects > 8 items."""
    client = _make_client()

    res_assets = client.post(
        "/api/compare",
        json={
            "mode": "assets",
            "base": {
                "fast_period": 5,
                "slow_period": 12,
                "allow_min_lot_override": True,
                "max_risk_per_trade_pct": 0.50,
            },
            "tickers": ["ITUB4.SA", "PETR4.SA", "WEGE3.SA"],
        },
    )
    assert res_assets.status_code == 200
    assert len(res_assets.json()["items"]) == 3

    res_ema = client.post(
        "/api/compare",
        json={
            "mode": "ema_pairs",
            "base": {"ticker": "ITUB4.SA"},
            "ema_pairs": [{"fast": 5, "slow": 12}, {"fast": 9, "slow": 21}],
        },
    )
    assert res_ema.status_code == 200
    assert len(res_ema.json()["items"]) == 2

    too_many = client.post(
        "/api/compare",
        json={
            "mode": "assets",
            "tickers": [f"A{i}.SA" for i in range(9)],
        },
    )
    assert too_many.status_code == 422


def test_ac04_ledger_inspect_accepts_valid_phase5_and_rejects_invalid(
    tmp_path: Path,
) -> None:
    """Verify POST /api/ledger/inspect validates Phase 5 JSON uploads and size bounds."""
    df = _make_ohlcv(70)
    exec_cfg = ExecutionConfig(initial_cash=100.0, b3_fee_pct=0.0003)
    risk_cfg = RiskConfig(
        initial_capital=100.0,
        allow_min_lot_override=True,
        max_risk_per_trade_pct=0.50,
    )
    ledger_path = tmp_path / "ledger.json"
    runner = PaperTradingRunner(
        broker=SimulatedPaperBroker(config=exec_cfg),
        risk_manager=RiskManager(config=risk_cfg),
        config=exec_cfg,
        ledger_path=ledger_path,
    )
    runner.run_simulation(
        ohlcv_df=df,
        strategy=EMACrossoverStrategy(fast_period=5, slow_period=12),
        ticker="ITUB4.SA",
        latency_ms=30.0,
    )

    client = _make_client()
    ok_resp = client.post(
        "/api/ledger/inspect",
        files={"file": ("ledger.json", ledger_path.read_bytes(), "application/json")},
    )
    assert ok_resp.status_code == 200
    payload = ok_resp.json()
    assert payload["summary"]["ticker"] == "ITUB4.SA"
    assert len(payload["equity_series"]) > 0

    bad_json = client.post(
        "/api/ledger/inspect",
        files={"file": ("bad.json", b"{not-json", "application/json")},
    )
    assert bad_json.status_code == 422

    oversized = client.post(
        "/api/ledger/inspect",
        files={
            "file": (
                "huge.json",
                b"x" * (MAX_LEDGER_BYTES + 1),
                "application/json",
            )
        },
    )
    assert oversized.status_code == 422

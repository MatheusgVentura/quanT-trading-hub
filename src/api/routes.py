"""FastAPI route handlers connecting the Quant Terminal SPA to domain services."""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import asdict
from datetime import datetime
from typing import Any

import pandas as pd
from fastapi import APIRouter, File, HTTPException, UploadFile

from src.api.schemas import AnalyzeRequest, CompareRequest
from src.dashboard.analytics import (
    compute_monthly_returns,
    compute_return_distribution,
    extract_trade_log,
    run_comparison,
)
from src.dashboard.exceptions import (
    DashboardConfigurationError,
    DashboardDataError,
    DashboardError,
    LedgerLoadError,
)
from src.dashboard.models import (
    B3_PRESET_ASSETS,
    MAX_LEDGER_BYTES,
    DashboardSnapshot,
    RiskTelemetrySnapshot,
)
from src.dashboard.service import (
    DashboardService,
    load_ledger_json,
    telemetry_from_ledger,
)
from src.data.exceptions import (
    DataDownloadError,
    DataValidationError,
    TickerNotFoundError,
)
from src.strategies.exceptions import StrategyError

_PRESET_PERIODS: tuple[str, ...] = ("6mo", "1y", "2y", "3y", "5y", "10y", "ytd", "max")


def _clean_float(value: object, digits: int = 4) -> float | None:
    """Convert numeric scalar to rounded finite float or None (never NaN/Inf)."""
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return round(num, digits)


def _fmt_date(ts: object) -> str:
    """Format a Timestamp/datetime into ISO YYYY-MM-DD for Lightweight Charts."""
    if isinstance(ts, (datetime, pd.Timestamp)):
        return ts.date().isoformat()
    return str(ts)[:10]


def _serialize_telemetry(telemetry: RiskTelemetrySnapshot) -> dict[str, Any]:
    """Serialize RiskTelemetrySnapshot into JSON-safe dictionary."""
    return {
        "ticker": telemetry.ticker,
        "execution_symbol": telemetry.execution_symbol,
        "kill_switch_status": telemetry.kill_switch_status.value,
        "halt_reason": telemetry.halt_reason.value,
        "daily_pnl_pct": round(telemetry.daily_pnl_pct * 100.0, 2),
        "max_daily_loss_limit_pct": round(
            telemetry.max_daily_loss_limit_pct * 100.0, 2
        ),
        "current_drawdown_pct": round(telemetry.current_drawdown_pct * 100.0, 2),
        "max_drawdown_limit_pct": round(telemetry.max_drawdown_limit_pct * 100.0, 2),
        "observed_latency_ms": round(telemetry.observed_latency_ms, 1),
        "max_latency_limit_ms": round(telemetry.max_latency_limit_ms, 1),
        "allow_day_trade": telemetry.allow_day_trade,
        "open_shares": telemetry.open_shares,
        "cash_balance": round(telemetry.cash_balance, 2),
        "total_equity": round(telemetry.total_equity, 2),
        "last_updated": telemetry.last_updated.isoformat(),
    }


def _serialize_snapshot(snapshot: DashboardSnapshot) -> dict[str, Any]:
    """Serialize a full DashboardSnapshot plus analytics into JSON-safe response."""
    ind_df = snapshot.ohlcv_with_indicators
    candles: list[dict[str, Any]] = []
    for ts, row in ind_df.iterrows():
        candles.append(
            {
                "time": _fmt_date(ts),
                "open": _clean_float(row["Open"]),
                "high": _clean_float(row["High"]),
                "low": _clean_float(row["Low"]),
                "close": _clean_float(row["Close"]),
                "volume": _clean_float(row["Volume"], digits=0),
                "ema_fast": _clean_float(row.get("EMA_Fast")),
                "ema_slow": _clean_float(row.get("EMA_Slow")),
                "signal": int(row["Signal"]) if pd.notna(row.get("Signal")) else 0,
            }
        )

    markers: list[dict[str, Any]] = []
    if not snapshot.trade_markers.empty:
        for _, mrow in snapshot.trade_markers.iterrows():
            markers.append(
                {
                    "time": _fmt_date(mrow["Timestamp"]),
                    "price": _clean_float(mrow["Close"]),
                    "action": str(mrow["Action"]),
                    "shares": int(mrow["Shares"]),
                    "equity": _clean_float(mrow["Equity"], digits=2),
                }
            )

    net_curve = snapshot.net_backtest.equity_curve
    risk_curve = snapshot.risk_adjusted_backtest.equity_curve
    paper_curve = snapshot.paper_report.equity_curve

    equity_series: list[dict[str, Any]] = []
    drawdown_series: list[dict[str, Any]] = []
    for ts in risk_curve.index:
        date_str = _fmt_date(ts)
        base_val = (
            _clean_float(net_curve.loc[ts, "Curva_Estrategia"] * 100.0, digits=2)
            if ts in net_curve.index
            else None
        )
        risk_val = _clean_float(
            risk_curve.loc[ts, "Curva_Estrategia"] * 100.0, digits=2
        )
        bench_val = _clean_float(
            risk_curve.loc[ts, "Curva_Benchmark"] * 100.0, digits=2
        )
        equity_series.append(
            {
                "time": date_str,
                "baseline": base_val,
                "risk_managed": risk_val,
                "benchmark": bench_val,
            }
        )
        drawdown_series.append(
            {
                "time": date_str,
                "baseline_dd": (
                    _clean_float(net_curve.loc[ts, "Drawdown"] * 100.0, digits=2)
                    if ts in net_curve.index
                    else None
                ),
                "risk_dd": _clean_float(
                    risk_curve.loc[ts, "Drawdown"] * 100.0, digits=2
                ),
            }
        )

    allocation_series: list[dict[str, Any]] = []
    for ts, prow in paper_curve.iterrows():
        allocation_series.append(
            {
                "time": _fmt_date(ts),
                "cash": _clean_float(prow["Cash"], digits=2),
                "position_value": _clean_float(prow["Position_Value"], digits=2),
                "equity": _clean_float(prow["Equity"], digits=2),
                "benchmark_equity": _clean_float(prow["Benchmark_Equity"], digits=2),
                "drawdown_pct": _clean_float(prow["Drawdown"], digits=2),
            }
        )

    trades, trade_summary = extract_trade_log(snapshot.paper_report)
    monthly = compute_monthly_returns(risk_curve["Curva_Estrategia"])
    ret_dist = compute_return_distribution(risk_curve["Retorno_Estrategia"])

    net_m = snapshot.net_backtest.metrics
    risk_m = snapshot.risk_adjusted_backtest.metrics
    paper = snapshot.paper_report

    receipts = [
        {
            "broker_order_id": r.broker_order_id,
            "client_order_id": r.client_order_id,
            "execution_symbol": r.execution_symbol,
            "side": r.side.value,
            "requested_shares": r.requested_shares,
            "filled_shares": r.filled_shares,
            "fill_price": _clean_float(r.fill_price),
            "b3_fee_paid": _clean_float(r.b3_fee_paid, digits=4),
            "status": r.status.value,
            "submitted_at": r.submitted_at.isoformat(),
            "filled_at": r.filled_at.isoformat() if r.filled_at else None,
            "message": r.message,
        }
        for r in paper.receipts
    ]

    return {
        "meta": {
            "ticker": snapshot.parameters.ticker,
            "execution_symbol": snapshot.telemetry.execution_symbol,
            "fast_period": snapshot.parameters.fast_period,
            "slow_period": snapshot.parameters.slow_period,
            "period": snapshot.parameters.period,
            "bars": len(candles),
            "trading_days": risk_m.trading_days,
        },
        "telemetry": _serialize_telemetry(snapshot.telemetry),
        "kpis": {
            "baseline": asdict(net_m),
            "risk_managed": asdict(risk_m),
            "paper": {
                "initial_cash": round(paper.initial_cash, 2),
                "final_cash": round(paper.final_cash, 2),
                "final_equity": round(paper.final_equity, 2),
                "total_return_pct": round(paper.total_return_pct, 2),
                "benchmark_return_pct": round(paper.benchmark_return_pct, 2),
                "max_drawdown_pct": round(paper.max_drawdown_pct, 2),
                "realized_pnl": round(paper.realized_pnl, 2),
                "total_fees_paid": round(paper.total_fees_paid, 4),
                "total_orders": paper.total_orders,
                "filled_orders": paper.filled_orders,
                "halted": paper.halted,
                "halt_count": paper.halt_count,
            },
        },
        "candles": candles,
        "markers": markers,
        "equity_series": equity_series,
        "drawdown_series": drawdown_series,
        "allocation_series": allocation_series,
        "trade_log": [asdict(t) for t in trades],
        "trade_summary": asdict(trade_summary),
        "monthly_returns": {
            "years": monthly.years,
            "rows": monthly.rows,
        },
        "return_distribution": asdict(ret_dist),
        "receipts": receipts,
    }


def _raise_http_for_domain_error(exc: Exception) -> None:
    """Translate domain exceptions into clean, structured HTTPException responses."""
    if isinstance(exc, TickerNotFoundError):
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    if isinstance(exc, DataDownloadError):
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if isinstance(
        exc,
        (
            DashboardConfigurationError,
            DashboardDataError,
            LedgerLoadError,
            DashboardError,
            DataValidationError,
            StrategyError,
            ValueError,
        ),
    ):
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    raise HTTPException(
        status_code=500, detail="Unexpected internal analysis error."
    ) from exc


def create_router(
    service_factory: Callable[[bool], DashboardService],
) -> APIRouter:
    """Build the FastAPI APIRouter with injected DashboardService factory."""
    router = APIRouter(prefix="/api", tags=["quant-terminal"])

    @router.get("/health")
    def health() -> dict[str, str]:
        """Return API liveness metadata."""
        return {"status": "ok", "service": "quant-terminal-api"}

    @router.get("/presets")
    def presets() -> dict[str, Any]:
        """Return curated B3 preset assets and allowed lookback periods."""
        return {
            "assets": [asdict(asset) for asset in B3_PRESET_ASSETS],
            "periods": list(_PRESET_PERIODS),
        }

    @router.post("/analyze")
    def analyze(request: AnalyzeRequest) -> dict[str, Any]:
        """Execute full Data + EMA + Risk Overlay + Paper R$ 100 analysis."""
        try:
            params = request.to_dashboard_parameters()
            service = service_factory(params.use_cache)
            snapshot = service.run_analysis(params)
            return _serialize_snapshot(snapshot)
        except Exception as exc:
            _raise_http_for_domain_error(exc)
            raise  # pragma: no cover

    @router.post("/compare")
    def compare(request: CompareRequest) -> dict[str, Any]:
        """Run bounded multi-asset or multi-EMA side-by-side comparison."""
        try:
            base_params = request.base.to_dashboard_parameters()
            service = service_factory(base_params.use_cache)
            pairs = (
                [(p.fast, p.slow) for p in request.ema_pairs]
                if request.ema_pairs is not None
                else None
            )
            result = run_comparison(
                service,
                base_params,
                mode=request.mode,
                tickers=request.tickers,
                ema_pairs=pairs,
            )
            return {
                "mode": result.mode,
                "items": [asdict(item) for item in result.items],
            }
        except Exception as exc:
            _raise_http_for_domain_error(exc)
            raise  # pragma: no cover

    @router.post("/ledger/inspect")
    async def inspect_ledger(file: UploadFile = File(...)) -> dict[str, Any]:  # noqa: B008
        """Validate and parse an uploaded Phase 5 execution JSON ledger."""
        try:
            raw_bytes = await file.read(MAX_LEDGER_BYTES + 1)
            if len(raw_bytes) > MAX_LEDGER_BYTES:
                raise LedgerLoadError(
                    f"Ledger file exceeds maximum allowed size of {MAX_LEDGER_BYTES} bytes."
                )
            source_name = file.filename or "uploaded_ledger.json"
            summary = load_ledger_json(raw_bytes, source_name=source_name)
            telemetry = telemetry_from_ledger(summary)

            equity_series: list[dict[str, Any]] = []
            for ts, row in summary.equity_curve.iterrows():
                equity_series.append(
                    {
                        "time": _fmt_date(ts),
                        "equity": _clean_float(row["Equity"], digits=2),
                        "benchmark_equity": _clean_float(
                            row["Benchmark_Equity"], digits=2
                        ),
                        "cash": _clean_float(row["Cash"], digits=2),
                        "position_value": _clean_float(row["Position_Value"], digits=2),
                        "drawdown_pct": _clean_float(row["Drawdown"], digits=2),
                    }
                )

            receipts = (
                summary.receipts.where(pd.notna(summary.receipts), None).to_dict(
                    orient="records"
                )
                if not summary.receipts.empty
                else []
            )

            return {
                "summary": {
                    "source_name": summary.source_name,
                    "schema_version": summary.schema_version,
                    "ticker": summary.ticker,
                    "initial_cash": round(summary.initial_cash, 2),
                    "final_cash": round(summary.final_cash, 2),
                    "final_equity": round(summary.final_equity, 2),
                    "total_return_pct": round(summary.total_return_pct, 2),
                    "benchmark_return_pct": round(summary.benchmark_return_pct, 2),
                    "max_drawdown_pct": round(summary.max_drawdown_pct, 2),
                    "realized_pnl": round(summary.realized_pnl, 2),
                    "total_fees_paid": round(summary.total_fees_paid, 4),
                    "total_orders": summary.total_orders,
                    "filled_orders": summary.filled_orders,
                    "trading_days": summary.trading_days,
                    "halted": summary.halted,
                    "halt_count": summary.halt_count,
                },
                "telemetry": _serialize_telemetry(telemetry),
                "equity_series": equity_series,
                "receipts": receipts,
            }
        except Exception as exc:
            _raise_http_for_domain_error(exc)
            raise  # pragma: no cover

    return router

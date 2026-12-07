"""Strict Pydantic v2 request schemas for the Quant Terminal REST API."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from src.dashboard.models import DashboardParameters


class AnalyzeRequest(BaseModel):
    """Validated parameters payload for POST /api/analyze."""

    model_config = ConfigDict(extra="forbid")

    ticker: str = Field(default="ITUB4.SA", min_length=1, max_length=20)
    start_date: date | None = None
    end_date: date | None = None
    period: str | None = Field(default="3y")
    fast_period: int = Field(default=9, ge=2, le=251)
    slow_period: int = Field(default=21, ge=3, le=252)
    initial_capital: float = Field(default=100.0, gt=0.0, le=10_000_000.0)
    b3_fee_pct: float = Field(default=0.0003, ge=0.0, lt=1.0)
    slippage_pct: float = Field(default=0.0, ge=0.0, lt=1.0)
    max_risk_per_trade_pct: float = Field(default=0.02, gt=0.0, le=1.0)
    allow_min_lot_override: bool = False
    stop_loss_pct: float = Field(default=0.05, gt=0.0, lt=1.0)
    trailing_stop_pct: float | None = Field(default=0.05, gt=0.0, lt=1.0)
    max_daily_loss_pct: float = Field(default=0.02, gt=0.0, lt=1.0)
    max_drawdown_pct: float = Field(default=0.10, gt=0.0, lt=1.0)
    max_latency_ms: float = Field(default=500.0, gt=0.0)
    allow_day_trade: bool = False
    simulated_latency_ms: float = Field(default=45.0, ge=0.0)
    use_cache: bool = True

    def to_dashboard_parameters(self) -> DashboardParameters:
        """Convert request payload into domain-validated DashboardParameters."""
        return DashboardParameters(
            ticker=self.ticker,
            start_date=self.start_date,
            end_date=self.end_date,
            period=self.period if self.start_date is None else None,
            fast_period=self.fast_period,
            slow_period=self.slow_period,
            initial_capital=self.initial_capital,
            b3_fee_pct=self.b3_fee_pct,
            slippage_pct=self.slippage_pct,
            max_risk_per_trade_pct=self.max_risk_per_trade_pct,
            allow_min_lot_override=self.allow_min_lot_override,
            stop_loss_pct=self.stop_loss_pct,
            trailing_stop_pct=self.trailing_stop_pct,
            max_daily_loss_pct=self.max_daily_loss_pct,
            max_drawdown_pct=self.max_drawdown_pct,
            max_latency_ms=self.max_latency_ms,
            allow_day_trade=self.allow_day_trade,
            simulated_latency_ms=self.simulated_latency_ms,
            use_cache=self.use_cache,
        )


class EmaPairSchema(BaseModel):
    """Fast/slow EMA period pair for multi-EMA comparison."""

    model_config = ConfigDict(extra="forbid")

    fast: int = Field(ge=2, le=251)
    slow: int = Field(ge=3, le=252)


class CompareRequest(BaseModel):
    """Validated payload for POST /api/compare (bounded to <= 8 items)."""

    model_config = ConfigDict(extra="forbid")

    mode: Literal["assets", "ema_pairs"] = "assets"
    base: AnalyzeRequest = Field(default_factory=AnalyzeRequest)
    tickers: list[str] | None = None
    ema_pairs: list[EmaPairSchema] | None = None

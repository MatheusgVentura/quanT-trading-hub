"""Pure quantitative analytics builders for the institutional Quant Terminal UI.

Provides strictly typed, side-effect-free builders for:
- Round-trip Trade Log extraction and summary statistics (AC01)
- Year x Month returns heatmap matrix and return distribution histogram (AC02)
- Bounded Multi-Asset and Multi-EMA side-by-side comparison engine (AC03)
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Any

import numpy as np
import pandas as pd

from src.dashboard.exceptions import DashboardConfigurationError
from src.dashboard.models import DashboardParameters, validate_ticker_symbol
from src.dashboard.service import DashboardService
from src.execution.models import OrderSide, OrderStatus
from src.execution.runner import PaperSimulationReport

MAX_COMPARISON_ITEMS = 8


@dataclass(frozen=True)
class TradeRecord:
    """Single round-trip (or currently open) paper execution trade."""

    trade_id: int
    entry_date: str
    exit_date: str | None
    holding_days: int
    shares: int
    entry_price: float
    exit_price: float
    gross_pnl: float
    b3_fees: float
    net_pnl: float
    return_pct: float
    exit_reason: str


@dataclass(frozen=True)
class TradeLogSummary:
    """Aggregate execution statistics derived from a list of TradeRecords."""

    total_trades: int
    closed_trades: int
    open_trades: int
    winning_trades: int
    losing_trades: int
    win_rate_pct: float
    avg_win_pct: float
    avg_loss_pct: float
    expectancy_brl: float
    total_net_pnl: float
    total_b3_fees: float
    avg_holding_days: float


@dataclass(frozen=True)
class MonthlyReturnsMatrix:
    """Year x Month (1..12 + YTD) percentage return matrix."""

    years: list[int]
    rows: list[dict[str, float | int | None]]


@dataclass(frozen=True)
class ReturnDistribution:
    """Histogram buckets and tail statistics for daily strategy returns."""

    bins: list[dict[str, float | int | str]]
    mean_pct: float
    median_pct: float
    std_pct: float
    best_day_pct: float
    worst_day_pct: float


@dataclass(frozen=True)
class ComparisonItemResult:
    """Single scenario output inside a multi-asset or multi-EMA comparison."""

    label: str
    ticker: str
    fast_period: int
    slow_period: int
    total_return_pct: float
    benchmark_return_pct: float
    cagr_pct: float
    sharpe_ratio: float
    max_drawdown_pct: float
    profit_factor: float
    total_trades: int
    win_rate_pct: float
    paper_final_equity: float
    normalized_equity: list[dict[str, Any]]


@dataclass(frozen=True)
class ComparisonResult:
    """Consolidated side-by-side comparison across up to 8 scenarios."""

    mode: str
    items: list[ComparisonItemResult]


def _classify_exit_reason(halted: bool, reason: str) -> str:
    """Classify a SELL execution step into a normalized exit reason token."""
    if halted:
        return "KILL_SWITCH_HALT"
    lowered = reason.lower()
    if "halt" in lowered or "kill" in lowered:
        return "KILL_SWITCH_HALT"
    if "trailing" in lowered:
        return "TRAILING_STOP"
    if "stop" in lowered:
        return "STOP_LOSS"
    return "SIGNAL_EXIT"


def extract_trade_log(
    paper_report: PaperSimulationReport,
) -> tuple[list[TradeRecord], TradeLogSummary]:
    """Reconstruct round-trip and open trades from a PaperSimulationReport (AC01).

    Args:
        paper_report: Completed Phase 5 paper trading simulation report.

    Returns:
        Tuple of ``(trades, summary)`` with deterministic ordering by ``trade_id``.
    """
    trades: list[TradeRecord] = []
    open_entry: dict[str, Any] | None = None
    trade_id = 0

    for step in paper_report.steps:
        receipt = step.order_receipt
        if (
            receipt is None
            or receipt.status != OrderStatus.FILLED
            or receipt.filled_shares <= 0
            or receipt.fill_price is None
        ):
            continue

        fill_ts: datetime = receipt.filled_at or step.timestamp
        if receipt.side == OrderSide.BUY:
            if open_entry is None:
                open_entry = {
                    "entry_ts": fill_ts,
                    "shares": receipt.filled_shares,
                    "entry_price": float(receipt.fill_price),
                    "entry_fee": float(receipt.b3_fee_paid),
                }
            else:
                prev_shares = int(open_entry["shares"])
                total_shares = prev_shares + receipt.filled_shares
                weighted_px = (
                    (prev_shares * float(open_entry["entry_price"]))
                    + (receipt.filled_shares * float(receipt.fill_price))
                ) / total_shares
                open_entry["shares"] = total_shares
                open_entry["entry_price"] = weighted_px
                open_entry["entry_fee"] = float(open_entry["entry_fee"]) + float(
                    receipt.b3_fee_paid
                )
        elif receipt.side == OrderSide.SELL and open_entry is not None:
            trade_id += 1
            entry_ts: datetime = open_entry["entry_ts"]
            shares = min(int(open_entry["shares"]), receipt.filled_shares)
            entry_px = float(open_entry["entry_price"])
            exit_px = float(receipt.fill_price)
            entry_fee = float(open_entry["entry_fee"])
            exit_fee = float(receipt.b3_fee_paid)
            gross_pnl = (exit_px - entry_px) * shares
            total_fees = entry_fee + exit_fee
            net_pnl = gross_pnl - total_fees
            notional = entry_px * shares
            return_pct = (net_pnl / notional) * 100.0 if notional > 0.0 else 0.0
            holding_days = max(0, (fill_ts.date() - entry_ts.date()).days)
            exit_reason = _classify_exit_reason(
                step.halted,
                step.verdict.reason,
            )
            trades.append(
                TradeRecord(
                    trade_id=trade_id,
                    entry_date=entry_ts.date().isoformat(),
                    exit_date=fill_ts.date().isoformat(),
                    holding_days=holding_days,
                    shares=shares,
                    entry_price=round(entry_px, 4),
                    exit_price=round(exit_px, 4),
                    gross_pnl=round(gross_pnl, 4),
                    b3_fees=round(total_fees, 4),
                    net_pnl=round(net_pnl, 4),
                    return_pct=round(return_pct, 2),
                    exit_reason=exit_reason,
                )
            )
            remaining = int(open_entry["shares"]) - shares
            if remaining > 0:
                open_entry["shares"] = remaining
                open_entry["entry_fee"] = 0.0
            else:
                open_entry = None

    if open_entry is not None:
        trade_id += 1
        entry_ts = open_entry["entry_ts"]
        shares = int(open_entry["shares"])
        entry_px = float(open_entry["entry_price"])
        entry_fee = float(open_entry["entry_fee"])
        pos = paper_report.final_account.positions.get(paper_report.ticker)
        if pos is not None:
            mark_px = float(pos.market_price)
        elif not paper_report.equity_curve.empty:
            mark_px = float(paper_report.equity_curve["Close"].iloc[-1])
        else:
            mark_px = entry_px
        last_ts = (
            paper_report.steps[-1].timestamp
            if paper_report.steps
            else paper_report.final_account.timestamp
        )
        gross_pnl = (mark_px - entry_px) * shares
        net_pnl = gross_pnl - entry_fee
        notional = entry_px * shares
        return_pct = (net_pnl / notional) * 100.0 if notional > 0.0 else 0.0
        holding_days = max(0, (last_ts.date() - entry_ts.date()).days)
        trades.append(
            TradeRecord(
                trade_id=trade_id,
                entry_date=entry_ts.date().isoformat(),
                exit_date=None,
                holding_days=holding_days,
                shares=shares,
                entry_price=round(entry_px, 4),
                exit_price=round(mark_px, 4),
                gross_pnl=round(gross_pnl, 4),
                b3_fees=round(entry_fee, 4),
                net_pnl=round(net_pnl, 4),
                return_pct=round(return_pct, 2),
                exit_reason="OPEN",
            )
        )

    closed = [t for t in trades if t.exit_date is not None]
    wins = [t for t in closed if t.net_pnl > 0.0]
    losses = [t for t in closed if t.net_pnl <= 0.0]

    closed_count = len(closed)
    win_rate = (len(wins) / closed_count * 100.0) if closed_count > 0 else 0.0
    avg_win = (sum(t.return_pct for t in wins) / len(wins)) if wins else 0.0
    avg_loss = (sum(t.return_pct for t in losses) / len(losses)) if losses else 0.0
    expectancy = (
        (sum(t.net_pnl for t in closed) / closed_count) if closed_count > 0 else 0.0
    )
    avg_days = (sum(t.holding_days for t in trades) / len(trades)) if trades else 0.0

    summary = TradeLogSummary(
        total_trades=len(trades),
        closed_trades=closed_count,
        open_trades=len(trades) - closed_count,
        winning_trades=len(wins),
        losing_trades=len(losses),
        win_rate_pct=round(win_rate, 2),
        avg_win_pct=round(avg_win, 2),
        avg_loss_pct=round(avg_loss, 2),
        expectancy_brl=round(expectancy, 4),
        total_net_pnl=round(sum(t.net_pnl for t in trades), 4),
        total_b3_fees=round(sum(t.b3_fees for t in trades), 4),
        avg_holding_days=round(avg_days, 1),
    )
    return trades, summary


def compute_monthly_returns(equity_series: pd.Series) -> MonthlyReturnsMatrix:
    """Compute a Year x Month (1..12 + YTD) percentage return matrix (AC02).

    Args:
        equity_series: Positive equity curve indexed by ``DatetimeIndex``.

    Returns:
        ``MonthlyReturnsMatrix`` with ``None`` for months lacking trading data.
    """
    if equity_series.empty or not isinstance(equity_series.index, pd.DatetimeIndex):
        return MonthlyReturnsMatrix(years=[], rows=[])

    clean = equity_series.astype(float).dropna().sort_index()
    if clean.empty:
        return MonthlyReturnsMatrix(years=[], rows=[])

    daily_ret = clean.pct_change().fillna(0.0)
    years = sorted({int(ts.year) for ts in clean.index})
    rows: list[dict[str, float | int | None]] = []

    for yr in years:
        year_mask = daily_ret.index.year == yr
        year_rets = daily_ret.loc[year_mask]
        row: dict[str, float | int | None] = {"year": yr}
        for month in range(1, 13):
            month_rets = year_rets.loc[year_rets.index.month == month]
            if month_rets.empty:
                row[str(month)] = None
            else:
                compounded = float((1.0 + month_rets).prod() - 1.0) * 100.0
                row[str(month)] = (
                    round(compounded, 2) if math.isfinite(compounded) else 0.0
                )
        ytd_val = float((1.0 + year_rets).prod() - 1.0) * 100.0
        row["ytd"] = round(ytd_val, 2) if math.isfinite(ytd_val) else 0.0
        rows.append(row)

    return MonthlyReturnsMatrix(years=years, rows=rows)


def compute_return_distribution(
    returns_series: pd.Series,
    *,
    num_bins: int = 16,
) -> ReturnDistribution:
    """Compute daily strategy return histogram buckets and summary statistics (AC02).

    Args:
        returns_series: Decimal daily returns (e.g., ``0.015`` for +1.5%).
        num_bins: Number of histogram buckets (clamped to ``>= 4``).

    Returns:
        ``ReturnDistribution`` with finite statistics and clean bucket labels.
    """
    if returns_series.empty:
        return ReturnDistribution(
            bins=[],
            mean_pct=0.0,
            median_pct=0.0,
            std_pct=0.0,
            best_day_pct=0.0,
            worst_day_pct=0.0,
        )

    pct_values = (
        returns_series.astype(float).replace([np.inf, -np.inf], np.nan).dropna() * 100.0
    )
    if pct_values.empty:
        return ReturnDistribution(
            bins=[],
            mean_pct=0.0,
            median_pct=0.0,
            std_pct=0.0,
            best_day_pct=0.0,
            worst_day_pct=0.0,
        )

    arr = pct_values.to_numpy(dtype=float)
    min_val = float(np.min(arr))
    max_val = float(np.max(arr))
    safe_bins = max(4, int(num_bins))

    if math.isclose(min_val, max_val, abs_tol=1e-9):
        bins_list: list[dict[str, float | int | str]] = [
            {
                "label": f"{min_val:.2f}%",
                "min": round(min_val, 4),
                "max": round(max_val, 4),
                "count": len(arr),
            }
        ]
    else:
        counts, edges = np.histogram(arr, bins=safe_bins)
        bins_list = []
        for idx, count in enumerate(counts.tolist()):
            left = float(edges[idx])
            right = float(edges[idx + 1])
            bins_list.append(
                {
                    "label": f"{left:+.2f}% to {right:+.2f}%",
                    "min": round(left, 4),
                    "max": round(right, 4),
                    "count": int(count),
                }
            )

    std_val = float(np.std(arr, ddof=1)) if len(arr) > 1 else 0.0
    return ReturnDistribution(
        bins=bins_list,
        mean_pct=round(float(np.mean(arr)), 4),
        median_pct=round(float(np.median(arr)), 4),
        std_pct=round(std_val if math.isfinite(std_val) else 0.0, 4),
        best_day_pct=round(max_val, 2),
        worst_day_pct=round(min_val, 2),
    )


def run_comparison(
    service: DashboardService,
    base_params: DashboardParameters,
    *,
    mode: str,
    tickers: list[str] | None = None,
    ema_pairs: list[tuple[int, int]] | None = None,
) -> ComparisonResult:
    """Run a bounded side-by-side comparison across assets or EMA pairs (AC03).

    Args:
        service: Headless ``DashboardService`` instance.
        base_params: Shared risk/execution/period parameters.
        mode: ``"assets"`` or ``"ema_pairs"``.
        tickers: List of 1..8 tickers when ``mode == "assets"``.
        ema_pairs: List of 1..8 ``(fast, slow)`` tuples when ``mode == "ema_pairs"``.

    Returns:
        ``ComparisonResult`` with normalized base-100 equity curves and ranked KPIs.

    Raises:
        DashboardConfigurationError: If mode or item count violates bounds.
    """
    if mode not in ("assets", "ema_pairs"):
        raise DashboardConfigurationError(
            f"Comparison mode must be 'assets' or 'ema_pairs', got {mode!r}."
        )

    scenarios: list[tuple[str, DashboardParameters]] = []
    if mode == "assets":
        if not tickers or len(tickers) > MAX_COMPARISON_ITEMS:
            raise DashboardConfigurationError(
                f"Provide between 1 and {MAX_COMPARISON_ITEMS} tickers for comparison."
            )
        seen_tickers: set[str] = set()
        for raw_t in tickers:
            clean_t = validate_ticker_symbol(raw_t)
            if clean_t in seen_tickers:
                continue
            seen_tickers.add(clean_t)
            scenarios.append((clean_t, replace(base_params, ticker=clean_t)))
    else:
        if not ema_pairs or len(ema_pairs) > MAX_COMPARISON_ITEMS:
            raise DashboardConfigurationError(
                f"Provide between 1 and {MAX_COMPARISON_ITEMS} EMA pairs for comparison."
            )
        seen_pairs: set[tuple[int, int]] = set()
        for fast, slow in ema_pairs:
            pair = (int(fast), int(slow))
            if pair in seen_pairs:
                continue
            seen_pairs.add(pair)
            label = f"EMA {pair[0]}/{pair[1]}"
            scenarios.append(
                (
                    label,
                    replace(base_params, fast_period=pair[0], slow_period=pair[1]),
                )
            )

    items: list[ComparisonItemResult] = []
    for label, params in scenarios:
        snapshot = service.run_analysis(params)
        risk_bt = snapshot.risk_adjusted_backtest
        m = risk_bt.metrics
        eq = risk_bt.equity_curve["Curva_Estrategia"].astype(float)
        base_val = float(eq.iloc[0]) if not eq.empty and float(eq.iloc[0]) > 0 else 1.0
        norm_series = (eq / base_val) * 100.0
        norm_points = [
            {
                "time": ts.date().isoformat()
                if isinstance(ts, (datetime, pd.Timestamp))
                else str(ts),
                "value": round(float(val), 4),
            }
            for ts, val in norm_series.items()
            if math.isfinite(float(val))
        ]
        items.append(
            ComparisonItemResult(
                label=label,
                ticker=params.ticker,
                fast_period=params.fast_period,
                slow_period=params.slow_period,
                total_return_pct=round(m.total_return_pct, 2),
                benchmark_return_pct=round(m.benchmark_return_pct, 2),
                cagr_pct=round(m.cagr_pct, 2),
                sharpe_ratio=round(m.sharpe_ratio, 2),
                max_drawdown_pct=round(m.max_drawdown_pct, 2),
                profit_factor=round(m.profit_factor, 2),
                total_trades=m.total_trades,
                win_rate_pct=round(m.win_rate_pct, 2),
                paper_final_equity=round(snapshot.paper_report.final_equity, 2),
                normalized_equity=norm_points,
            )
        )

    items.sort(key=lambda item: item.total_return_pct, reverse=True)
    return ComparisonResult(mode=mode, items=items)

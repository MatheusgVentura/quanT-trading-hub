# Specification: Yahoo Finance Incomplete Trailing Bar Sanitization (`007-yfinance-placeholder-bar-fix`)

**Status:** completed  
**Date:** 2026-11-11  
**Domain Area:** `src/data/`  

---

## 1. Objective
Sanitize incomplete current-session placeholder bars returned by `yfinance.download()` inside `YFinanceDataProvider` (`src/data/yfinance_provider.py`) so that live B3 queries using relative periods (`6mo`, `1y`, `2y`, `3y`, `5y`, `ytd`, `max`) succeed reliably across the Dashboard, Strategy Backtester, and Paper Trading layers—while preserving 100% of `OHLCVValidator`'s strict historical price integrity checks (`001-data-infrastructure` AC04).

**Observed Production Symptom (2026-11-11):**
Live `yf.download(tickers=t, period="3y", interval="1d", auto_adjust=False)` calls for `ITUB4.SA`, `PETR4.SA`, `VALE3.SA`, and `WEGE3.SA` returned a trailing unclosed-session row for `2026-11-11` containing `Open=0.0`, `High=0.0`, `Low=0.0`, `Close=41.72`, `Volume=0`. Because `OHLCVValidator` strictly rejects any row with `Price <= 0`, all preset quick-period dashboard runs failed with `DataValidationError`.

---

## 2. Out of Scope
* Relaxing or weakening `OHLCVValidator` rules against `Price <= 0` in historical data (`001-data-infrastructure` AC04 remains strictly enforced).
* Fetching intraday sub-daily live quotes or streaming partial candles.
* Backfilling missing OHLC fields with synthetic prices or forward-filling `0.0` prices into real market bars.
* Caching unvalidated raw Yahoo Finance responses (only validated `OHLCVValidator` outputs may ever reach Parquet cache).

---

## 3. Acceptance Criteria
* **AC01:** **Trailing Incomplete Bar Detection (`YFinanceDataProvider`):** Before invoking `OHLCVValidator.validate_and_clean()`, `YFinanceDataProvider.fetch_ohlcv()` must inspect the raw DataFrame returned by `yfinance.download()` (supporting both single-level and `MultiIndex` columns) and detect whether the chronologically **last bar** is an unclosed/untraded placeholder row characterized by zero trading volume (`Volume == 0` or `NaN` coerced to `0`) **AND** at least one non-positive or missing OHLC price (`<= 0` or `NaN` in `Open`, `High`, `Low`, `Close`).
* **AC02:** **Safe Trailing Bar Removal (Flat & MultiIndex):** When AC01 holds on the trailing bar(s) and at least one prior row remains, `YFinanceDataProvider` must strip those trailing placeholder bar(s) cleanly and log a descriptive warning/diagnostic message (without exposing secrets), then pass the remaining DataFrame to `OHLCVValidator.validate_and_clean()` and write the clean validated DataFrame to cache.
* **AC03:** **Preserve Strict Rejection of Real Historical Corruption:** Any series containing non-positive prices (`<= 0`) in non-trailing historical bars, in trailing bars with strictly positive trading volume (`Volume > 0`), or in every bar (leaving an empty DataFrame after stripping) must **not** be silently repaired and must still raise `DataValidationError` from `OHLCVValidator`.
* **AC04:** **No Regression on Existing Data & Dashboard Pipelines:** Cached Parquet lookups (`cache_manager.get()`), `TickerNotFoundError` on empty downloads, `DataDownloadError` on network failures, and strict `OHLCVValidator` unit tests must remain intact, and the DashboardService default `3y` pipeline must run cleanly when `yf.download` returns a realistic B3 series ending with a `0.0` placeholder bar.
* **AC05:** **Quality Gates Compliance:** All changes and unit tests must pass `ruff check .`, `ruff format --check .`, `mypy --strict src tests`, and `pytest --cov=src -v`.

---

## 4. Edge Cases
* **MultiIndex vs Flat Columns from `yf.download`:** `yfinance` returns `MultiIndex` columns (`('Open', 'ITUB4.SA')`, etc.) in newer versions and flat columns in mocks/older versions; detection must extract the ticker slice (or single-level columns) safely without failing on missing columns (leaving missing-column checks to `OHLCVValidator`).
* **Zero-Price Placeholder Only on All Rows (e.g., broken single-row feed):** If stripping trailing placeholder bars would leave zero rows, keep the raw frame (or raise `DataValidationError`) so the error clearly reports invalid price/empty validated series instead of `TickerNotFoundError`.
* **Historical Zero-Volume Valid Halt Day vs Zero-Price Placeholder:** A real historical stock suspension bar with valid positive OHLC prices (`Open > 0, High > 0, Low > 0, Close > 0, Volume == 0`) must **NOT** be stripped (only bars with non-positive/missing OHLC AND `Volume <= 0` qualify as placeholder bars).
* **Unsorted Dates from Upstream:** Sort chronologically (or identify max index timestamp) before deciding which bar(s) are strictly trailing so an unsorted placeholder date cannot bypass historical checks or wrongly strip valid latest bars.
* **Single Valid Trailing Bar With Positive Prices & `Volume == 0` vs `High < Low` Corruption:** An invalid candle with `High < Low` or `Open <= 0` alongside `Volume > 0` must still trigger `DataValidationError`.

---

## 5. Contracts and Data Models
No public interfaces or dataclass signatures change (`IDataProvider.fetch_ohlcv` contract remains identical). Internally in `src/data/yfinance_provider.py`:

```python
def _strip_trailing_placeholder_bars(
    raw_df: pd.DataFrame,
    *,
    ticker: str,
) -> pd.DataFrame:
    """Drop incomplete current-session trailing bars emitted by yfinance (OHLC <= 0 and Volume <= 0)."""
```

Behavior contract:
1. Non-intrusive: returns `raw_df` unchanged if `raw_df` is empty, lacks OHLCV price/volume columns, has non-placeholder latest bar, or stripping would empty the DataFrame.
2. Preserves all valid historical bars and leaves `OHLCVValidator.validate_and_clean()` as the sole authority for physical price constraints and column/timezone normalization.

---

## 6. Abuse and Security Risks
* **Silent Data Masking / Masked Integrity Corruption:** Stripping all `<= 0` rows globally could mask corrupt vendor feeds or splits/delisting bugs in backtests. By restricting stripping exclusively to **chronologically trailing bars** where **both** `Volume <= 0` and at least one OHLC field is `<= 0`/`NaN`, historical data corruption can never pass silently into backtest or risk calculations.
* **Cache Poisoning:** Cache writes continue occurring strictly after `OHLCVValidator.validate_and_clean()` succeeds, preventing malformed raw payloads from being persisted into `.cache/data/*.parquet`.
* **Log Injection:** Any warning emitted when stripping a trailing placeholder bar must sanitize/limit the ticker representation and avoid leaking environment or stack secrets.

---

## 7. Open Questions
1. Should we emit a standard `logging.warning` (via module logger) when a trailing placeholder bar is dropped, or keep execution completely silent at INFO/DEBUG level? *(Default proposed: standard Python `logger.warning(...)` in `src/data/yfinance_provider.py` so CLI/Streamlit logs reflect skipped unclosed bars cleanly without printing to stdout).*
2. Should stripping apply **only** to the trailing bar (`Volume <= 0` + non-positive/NaN OHLC) even if multiple consecutive non-trading weekend/holiday placeholder rows appear at the very end (e.g., 1-2 trailing bars), as long as all earlier rows are untouched? *(Default proposed: strip contiguous trailing placeholder rows from the chronological end while keeping >= 1 row intact).*

---

## 8. Assumptions Made
* Legitimate trading bars never have simultaneous `Volume <= 0` and zero/negative OHLC prices (`Open=0.0` or `Low=0.0`).
* Excluding an incomplete/unsettled current-day placeholder bar produces accurate settled end-of-day (`1d`) research and paper-trading simulations matching Yahoo Finance behavior after market settlement.
* Downstream layers (`src/backtest/`, `src/strategies/`, `src/risk/`, `src/execution/`, `src/dashboard/`) require zero signature or behavior changes once `YFinanceDataProvider` returns clean historical settled bars.


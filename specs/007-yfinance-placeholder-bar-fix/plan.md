# Technical Plan: Yahoo Finance Incomplete Trailing Bar Sanitization (`007-yfinance-placeholder-bar-fix`)

**Date:** 2026-11-11  
**Spec Reference:** `specs/007-yfinance-placeholder-bar-fix/spec.md`

---

## 1. Architectural Decision & Placement
Implement `_strip_trailing_placeholder_bars(raw_df, ticker=ticker)` as an adapter preprocessing helper inside `src/data/yfinance_provider.py`, invoked immediately before `OHLCVValidator.validate_and_clean(raw_df, ticker=ticker)` inside `YFinanceDataProvider.fetch_ohlcv()`.

### Data Flow
```text
yf.download(...) -> raw_df (flat or MultiIndex)
  -> _strip_trailing_placeholder_bars(raw_df, ticker=ticker)
     - resolves ticker slice if MultiIndex
     - normalizes candidate column lookup case-insensitively
     - evaluates contiguous chronologically-trailing rows where Volume <= 0/NaN AND any OHLC <= 0/NaN
     - drops those trailing placeholder rows only if >= 1 prior row remains
  -> OHLCVValidator.validate_and_clean(cleaned_raw_df, ticker=ticker)  # unchanged strict gate!
  -> DataCacheManager.set(cache_key, validated_df)
```

---

## 2. Considered & Discarded Alternatives
1. **Weakening `OHLCVValidator` to drop `<= 0` rows globally:**
   * *Discarded:* Violates `001-data-infrastructure` AC04 and creates a dangerous silent-corruption vector where negative/zero historical corruptions in backtests would be silently hidden rather than failing loudly.
2. **Workaround inside `DashboardService` (forcing `end_date=today`):**
   * *Discarded:* Fragile around timezone/after-hours cutoffs, leaves `StrategyBacktestRunner`, CLI tools, and integration scripts exposed to the exact same `yfinance` failure, and breaks clean `period="3y"` cache keys.
3. **Switching `yf.download` to `yf.Ticker(ticker).history(...)`:**
   * *Discarded:* Confirmed live on 2026-11-11 that `yf.Ticker(t).history()` exhibits the exact same trailing `0.0` bar anomaly across `ITUB4.SA`, `PETR4.SA`, `VALE3.SA`, and `WEGE3.SA`, and would unnecessarily break mocks in existing `test_yfinance_provider.py`.

---

## 3. Verification Strategy
* Add targeted mocked unit tests in `tests/unit/test_data/test_yfinance_provider.py` mapped to `AC01`–`AC04` covering:
  * MultiIndex and flat DataFrames ending with an incomplete `0.0` / `Volume=0` placeholder bar.
  * Preservation of trailing valid zero-volume bar (all OHLC `> 0`).
  * Strict `DataValidationError` preservation for mid-series `<= 0` corruption, `Volume > 0` zero-price corruption, and all-placeholder feeds.
* Add a regression test in `tests/unit/test_dashboard/test_service.py` confirming `DashboardService` with `YFinanceDataProvider` (mocked `yf.download` containing a trailing `0.0` placeholder row) executes cleanly end-to-end.
* Verify all quality gates (`ruff`, `mypy --strict`, `pytest --cov=src`).


# Tasks: Yahoo Finance Incomplete Trailing Bar Sanitization (`007-yfinance-placeholder-bar-fix`)

**Status:** completed

---

- [x] **Task 7.1:** Implement `_strip_trailing_placeholder_bars` and warning diagnostics in `src/data/yfinance_provider.py` to strip trailing incomplete current-session placeholder rows (`Volume <= 0` and non-positive/NaN OHLC) prior to `OHLCVValidator.validate_and_clean()`, preserving strict validation on historical corruption, positive-volume anomalies, and all-placeholder feeds. *(Mapped to: AC01, AC02, AC03)*
- [x] **Task 7.2:** Add unit tests in `tests/unit/test_data/test_yfinance_provider.py` (MultiIndex and flat trailing placeholder stripping, historical/positive-volume strict rejection, all-placeholder failure, valid zero-volume preservation) and an end-to-end mocked `DashboardService` + `YFinanceDataProvider` integration check in `tests/unit/test_dashboard/test_service.py`. *(Mapped to: AC01, AC02, AC03, AC04)*
- [x] **Task 7.3:** Run full quality gates (`ruff check .`, `ruff format --check .`, `mypy --strict src tests`, `pytest --cov=src -v`), verify live `ITUB4.SA` `3y` quick-period execution, and update `PROGRESS.md`. *(Mapped to: AC04, AC05)*


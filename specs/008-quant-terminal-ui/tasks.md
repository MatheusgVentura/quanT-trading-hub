# Tasks: Institutional Quant Terminal UI & FastAPI Backend (`008-quant-terminal-ui`)

**Status:** completed

---

- [x] **Task 8.1:** Add backend API dependencies (`fastapi`, `uvicorn[standard]`, `python-multipart`, `httpx`) to `requirements.txt` and install them into `venv`. *(Mapped to: AC04, AC11)*
- [x] **Task 8.2:** Implement pure analytics module `src/dashboard/analytics.py` (Trade Log round-trip extractor + summary stats, Monthly Returns Year × Month matrix, Return Distribution histogram, and bounded Multi-Asset / Multi-EMA comparison runner) with full unit tests in `tests/unit/test_dashboard/test_analytics.py`. *(Mapped to: AC01, AC02, AC03)*
- [x] **Task 8.3:** Implement FastAPI backend in `src/api/` (`schemas.py`, `routes.py`, `app.py`, `__init__.py`) exposing `/api/health`, `/api/presets`, `/api/analyze`, `/api/compare`, and `/api/ledger/inspect` with strict Pydantic v2 validation, `NaN -> null` JSON hygiene, localhost CORS, optional `frontend/dist` static serving, and full offline `TestClient` tests in `tests/unit/test_api/test_routes.py`. *(Mapped to: AC04, AC11)*
- [x] **Task 8.4:** Scaffold `frontend/` with Vite + React + TypeScript + Tailwind CSS v4 + `lightweight-charts` + `lucide-react`, configure Vite `/api` proxy, implement the Quant Terminal dark graphite design tokens (`Inter` + `JetBrains Mono` `tabular-nums`, 1px hairlines), typed API client (`src/lib/api.ts`), and shell layout (48px Top Command Bar, collapsible Parameter Drawer, dense KPI Tape). *(Mapped to: AC05)*
- [x] **Task 8.5:** Implement **Chart & Execution** workspace tab using TradingView Lightweight Charts: interactive Candlesticks + EMA Fast/Slow overlays + BUY/EXIT/HALT markers + Volume histogram + OHLCV crosshair HUD, plus synchronized Equity Comparison and Underwater Drawdown charts. *(Mapped to: AC06)*
- [x] **Task 8.6:** Implement **Trade Log** tab (sortable, filterable dense table, summary strip, CSV & JSON export), **Monthly & Distribution** tab (Year × Month + YTD color-scaled heatmap + return distribution histogram), **Comparator** tab (multi-asset / multi-EMA normalized chart + ranked KPI table), and **Ledger Inspector** tab (drag-and-drop Phase 5 JSON upload + replay). *(Mapped to: AC07, AC08, AC09, AC10)*
- [x] **Task 8.7:** Run all quality gates (`ruff check .`, `ruff format --check .`, `mypy --strict src tests`, `pytest --cov=src -v`, `npm run typecheck`, `npm run build`), update `README.md` and `PROGRESS.md`, and verify the live terminal end-to-end. *(Mapped to: AC11, AC12)*

# Technical Plan: Institutional Quant Terminal UI & FastAPI Backend (`008-quant-terminal-ui`)

**Date:** 2026-12-06  
**Spec Reference:** `specs/008-quant-terminal-ui/spec.md`

---

## 1. Architectural Overview

```text
frontend/ (Vite + React + TypeScript + Tailwind CSS v4 + TradingView Lightweight Charts)
  ├── Top Command Bar (ticker, period, EMA, Run, Risk/Kill-Switch pill)
  ├── Collapsible Parameter Drawer (Risk, Stops, Sizing, B3 Fees, Latency)
  ├── Dense KPI Tape (tabular-nums)
  └── Workspace Tabs:
        1. Chart & Execution (Lightweight Charts: Candles + EMA + Volume + Markers, Equity, Drawdown)
        2. Trade Log (sortable/filterable table + CSV/JSON export)
        3. Monthly & Distribution (Year x Month heatmap + return histogram)
        4. Comparator (multi-asset / multi-EMA normalized chart + KPI table)
        5. Ledger Inspector (Phase 5 JSON upload + replay)
            │
            ▼ HTTP JSON (/api/* via Vite proxy in dev, same-origin in prod)
src/api/ (FastAPI + Pydantic v2)
  ├── app.py      (FastAPI factory, CORS, error handlers, optional static dist mount)
  ├── schemas.py  (strict Pydantic v2 request/response models)
  └── routes.py   (health, presets, analyze, compare, ledger/inspect)
            │
            ▼ Direct Python calls (zero business-logic duplication)
src/dashboard/
  ├── service.py   (existing DashboardService + load_ledger_json)
  ├── models.py    (existing DashboardParameters + B3_PRESET_ASSETS)
  └── analytics.py (NEW: Trade Log, Monthly Heatmap, Return Distribution, Comparator)
```

---

## 2. Key Technical Decisions

1. **Pure Domain Analytics in `src/dashboard/analytics.py`:**
   * All new analytical computations (Trade Log round-trip pairing, Year × Month return matrix, return distribution histogram, and multi-item comparison) live in pure Python functions tested with `pytest` and `mypy --strict`, completely independent of FastAPI or React.
2. **TradingView Lightweight Charts (`lightweight-charts` v5):**
   * Purpose-built HTML5 Canvas financial charting library used by institutional terminals and crypto/equity desks. Delivers native 60fps zoom/pan, candlesticks, overlaid EMA lines, price/time crosshair readouts, volume histogram, and exact `BUY`/`EXIT`/`HALT` series markers with a tiny bundle size (~45 KB gzipped).
3. **Zero-Bloat Custom Components for Heatmap & Histogram:**
   * Instead of pulling in Recharts/Plotly on the frontend, the Year × Month Heatmap uses semantic CSS Grid/Table cells with tabular monospace numbers and exact diverging color scales, and the Return Distribution Histogram uses crisp responsive SVG bars with hover tooltips. This eliminates visual inconsistency and keeps the UI razor-sharp.
4. **Strict JSON Hygiene (No `NaN` / `Infinity`):**
   * Pandas warm-up `NaN`s in EMA columns or partial months in the heatmap are explicitly sanitized to `None` (`null` in JSON) before serialization so `JSON.parse` in browsers never breaks.
5. **Single-Command Production Mode + Fast Dev Mode:**
   * In development: `uvicorn src.api.app:app --reload` (port `8000`) + `npm run dev` (port `5173` with Vite `/api` proxy).
   * In production/daily use: once `npm run build` generates `frontend/dist/`, FastAPI mounts and serves the SPA automatically on `http://127.0.0.1:8000`.

---

## 3. Considered & Discarded Alternatives
1. **Rewriting CSS inside Streamlit:**
   * *Discarded:* Streamlit's rerun execution model, iframe widget boundaries, and opinionated layout grid fundamentally limit density, crosshair chart synchronization, instant tab switching, and institutional terminal ergonomics.
2. **Next.js App Router:**
   * *Discarded:* Adds SSR/server-component complexity with zero benefit for a local quantitative research terminal backed by Python/FastAPI. Vite + React SPA builds in <2s and can be served directly as static files by FastAPI.
3. **Plotly.js in React:**
   * *Discarded:* Heavy (~3.5 MB) and feels sluggish compared to TradingView Lightweight Charts for candlestick zooming, panning, and crosshair inspection.

---

## 4. Verification Strategy
* **Backend Unit & API Tests (`pytest --cov=src -v`):**
  * `tests/unit/test_dashboard/test_analytics.py`: Trade Log (closed, open, halt, zero-trades), Monthly Heatmap (multi-year, partial years, flat equity), Return Distribution, Multi-Asset & Multi-EMA Comparator (including >8 item rejection).
  * `tests/unit/test_api/test_routes.py`: FastAPI `TestClient` with injected fake `IDataProvider` covering `/api/health`, `/api/presets`, `/api/analyze`, `/api/compare`, `/api/ledger/inspect` (valid, oversized, invalid JSON, XSS ticker), and `null` warm-up JSON hygiene.
* **Static Analysis:** `ruff check .`, `ruff format --check .`, `mypy --strict src tests`.
* **Frontend Verification:** `npm run typecheck` (`tsc --noEmit`) and `npm run build` inside `frontend/`.
* **Live Smoke Verification:** Boot FastAPI serving `frontend/dist` and verify live rendering + interactive flows in the browser.

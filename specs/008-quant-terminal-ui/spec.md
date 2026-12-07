# Specification: Institutional Quant Terminal UI & FastAPI Backend (`008-quant-terminal-ui`)

**Status:** completed  
**Date:** 2026-12-06  
**Domain Area:** `src/dashboard/analytics.py`, `src/api/`, `frontend/`  

---

## 1. Objective
Replace the shallow, generic Streamlit presentation layer with a high-density, institutional-grade **Quant Terminal** built on **FastAPI + React (Vite + TypeScript + Tailwind CSS) + TradingView Lightweight Charts**. The new interface eliminates decorative "AI slop" styling in favor of a disciplined dark graphite/obsidian terminal aesthetic (`tabular-nums`, 1px hairline borders, dense data tables, zero wasted chrome) while adding four deep analytical views: interactive candlesticks with EMA overlays and execution markers, a filterable/exportable Trade Log, a Year × Month Returns Heatmap with return distribution, and a side-by-side Multi-Asset / Multi-EMA Comparator.

---

## 2. Out of Scope
* Live brokerage order routing or real-money execution (remains simulated paper trading and offline ledger inspection).
* User authentication, multi-tenant accounts, or remote cloud deployment infrastructure.
* Adding new trading strategy classes beyond `EMACrossoverStrategy` (multi-strategy catalog belongs to a future spec).
* Deleting existing `src/dashboard/` Streamlit modules or breaking existing Phase 6 tests during this migration (the headless `DashboardService` and existing tests remain intact).
* Real-time WebSocket tick streaming (historical daily `1d` bars via `YFinanceDataProvider` remain the data source).

---

## 3. Acceptance Criteria
* **AC01:** **Trade Log Analytics (`src/dashboard/analytics.py`):** Implement a pure, strictly typed trade-log extractor that reconstructs round-trip trades (closed and currently open positions) from `PaperSimulationReport` with `trade_id`, `entry_date`, `exit_date`, `holding_days`, `shares`, `entry_price`, `exit_price`, `gross_pnl`, `b3_fees`, `net_pnl`, `return_pct`, and `exit_reason` (`SIGNAL_EXIT`, `STOP_LOSS`, `TRAILING_STOP`, `KILL_SWITCH_HALT`, `OPEN`), plus summary stats (`win_rate_pct`, `avg_win_pct`, `avg_loss_pct`, `expectancy`).
* **AC02:** **Monthly Returns Matrix & Return Distribution (`src/dashboard/analytics.py`):** Implement pure builders computing (a) a Year × Month (Jan–Dec + YTD) percentage return matrix from the strategy equity curve and (b) a return distribution histogram (bins, counts, best/worst/mean/median daily returns), handling partial years and flat equity gracefully without NaN/Inf.
* **AC03:** **Side-by-Side Comparison Engine (`src/dashboard/analytics.py`):** Implement a bounded comparison runner (`max 8 items` per request) supporting both **multi-asset** (different tickers, shared EMA/risk config) and **multi-EMA** (same ticker, different `(fast_period, slow_period)` pairs), returning aligned normalized equity curves (base `100.0`) and a ranked comparative KPI table.
* **AC04:** **FastAPI REST Backend (`src/api/`):** Expose typed Pydantic v2 endpoints:
  * `GET /api/health`
  * `GET /api/presets`
  * `POST /api/analyze` (returns full candlestick OHLCV, EMA overlays, trade markers, equity comparison, drawdown, capital allocation, KPIs, telemetry, trade log, monthly heatmap, return distribution, and receipts)
  * `POST /api/compare` (multi-asset or multi-EMA comparison, max 8 items)
  * `POST /api/ledger/inspect` (validates uploaded Phase 5 JSON ledger `<= 10 MB` via `load_ledger_json`)
  with strict validation, structured JSON error responses (`400`/`422`/`502`), and localhost-only CORS allowlist.
* **AC05:** **Terminal Design System & Layout (`frontend/`):** Build a Vite + React + TypeScript + Tailwind CSS SPA with a disciplined dark graphite/obsidian institutional palette (`#0A0B0D` canvas, `#111317` panels, `#22262F` 1px borders, `Inter` + `JetBrains Mono` with `tabular-nums`), a compact 48px Top Command Bar (ticker selector, period pills, EMA inputs, Run button, live Risk/Kill-Switch status badge), a collapsible Risk & Execution Parameter Drawer, and a single-row dense KPI Tape.
* **AC06:** **Interactive Candlestick + EMA + Volume + Equity Charts (`frontend/`):** Render the primary market chart using **TradingView Lightweight Charts** with candlesticks, EMA Fast/Slow line series, `BUY`/`EXIT`/`HALT` price markers, integrated Volume histogram, crosshair OHLCV readout, plus synchronized Equity Comparison (Baseline vs Risk-Managed vs Buy & Hold) and Underwater Drawdown charts.
* **AC07:** **Interactive Trade Log View (`frontend/`):** Render a sortable, filterable (All / Winners / Losers / Halts) dense tabular Trade Log with summary strip and one-click client-side **Export CSV** and **Export JSON** downloads.
* **AC08:** **Monthly Heatmap & Return Distribution View (`frontend/`):** Render a color-scaled Year × Month (+ YTD) interactive heatmap table alongside a return distribution histogram with key tail statistics.
* **AC09:** **Multi-Asset / Multi-EMA Comparator View (`frontend/`):** Provide a dedicated workspace tab allowing users to compare up to 8 B3 tickers or EMA parameter pairs side by side with an overlaid normalized equity chart and sortable comparative metrics table.
* **AC10:** **Phase 5 Ledger Inspector View (`frontend/`):** Provide a drag-and-drop JSON ledger uploader connected to `POST /api/ledger/inspect`, displaying parsed telemetry, equity/drawdown curves, and execution receipts with clear error feedback on malformed/oversized files.
* **AC11:** **Backend & Frontend Verification Gates:** All Python code passes `ruff check .`, `ruff format --check .`, `mypy --strict src tests`, and `pytest --cov=src -v` (with FastAPI `TestClient` tests mapped to AC01–AC04). Frontend passes `npm run typecheck` (`tsc --noEmit`) and `npm run build` with zero TypeScript or bundle errors.
* **AC12:** **Developer Ergonomics & Documentation:** Update `README.md` and `PROGRESS.md` with clear instructions for running the FastAPI backend and Vite frontend (plus production static serving via FastAPI when `frontend/dist` is built).

---

## 4. Edge Cases
* **Zero Executed Trades (Strict R$ 100 / 2% Risk Sizing):** Trade Log must render a clean empty-state explanation (noting strict 2% risk cap vs share price and pointing to the Min-Lot Override toggle), while Monthly Heatmap and Charts still render flat R$ 100 equity without division-by-zero or NaN errors.
* **Open Position at End of Backtest Window:** A trade entered before the last bar with no subsequent exit must appear in the Trade Log marked as `OPEN` with mark-to-market unrealized PnL at the final close.
* **Partial Calendar Years in Monthly Heatmap:** Months without trading data in the first or last year of the window must render as `—` (neutral cell), not `0.00%`.
* **Partial Failure in Multi-Asset Comparison:** If one ticker in a multi-asset comparison fails validation or download, return a structured per-item error or fail clearly with `422`/`502` without crashing the server.
* **Kill-Switch Halted Run:** Top Command Bar status pill must switch immediately to high-contrast crimson `HALTED` with the exact halt reason (`LATENCY_LIMIT`, `DAILY_LOSS_LIMIT`, `MAX_DRAWDOWN_LIMIT`), and `HALT` markers must appear on the candlestick chart.
* **NaN / Inf Values in Warm-up EMAs:** JSON serialization in FastAPI must convert pandas `NaN` values in warm-up bars to `null` (never invalid JSON `NaN`), so strict JSON parsers in browsers never fail.

---

## 5. Contracts and Data Models

### 5.1 Backend Analytics (`src/dashboard/analytics.py`)
```python
@dataclass(frozen=True)
class TradeRecord:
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
    exit_reason: str  # "SIGNAL_EXIT" | "STOP_LOSS" | "TRAILING_STOP" | "KILL_SWITCH_HALT" | "OPEN"


@dataclass(frozen=True)
class MonthlyReturnsMatrix:
    years: list[int]
    rows: list[
        dict[str, float | int | None]
    ]  # {"year": 2024, "1": 2.3, ..., "12": -1.1, "ytd": 14.2}


@dataclass(frozen=True)
class ReturnDistribution:
    bins: list[
        dict[str, float | int | str]
    ]  # {"label": "-2.0% to -1.0%", "min": -2.0, "max": -1.0, "count": 12}
    mean_pct: float
    median_pct: float
    std_pct: float
    best_day_pct: float
    worst_day_pct: float
```

### 5.2 FastAPI Endpoints (`src/api/`)
* `GET /api/health` → `{"status": "ok", "service": "quant-terminal-api"}`
* `GET /api/presets` → `{"assets": [...], "periods": ["6mo", "1y", "2y", "3y", "5y", "10y", "ytd", "max"]}`
* `POST /api/analyze` → Request: `AnalyzeRequest` (mirrors `DashboardParameters`); Response: `AnalyzeResponse` (meta, telemetry, kpis, candles, equity_series, drawdown_series, allocation_series, markers, trade_log, trade_summary, monthly_returns, return_distribution, receipts).
* `POST /api/compare` → Request: `CompareRequest` (`mode: "assets" | "ema_pairs"`, `base: AnalyzeRequest`, `tickers?: list[str]`, `ema_pairs?: list[EmaPair]`, max 8 items); Response: `CompareResponse` (items with KPIs + normalized equity curves).
* `POST /api/ledger/inspect` → Request: multipart file upload (`file`) or JSON body (`<= 10 MB`); Response: `LedgerInspectResponse` (summary, telemetry, equity_series, drawdown_series, receipts).

---

## 6. Abuse and Security Risks
* **Ticker & Input Injection:** All tickers validated against `^[A-Z0-9^._=-]{1,20}$` via `validate_ticker_symbol()`; numeric bounds strictly enforced by Pydantic v2 + `DashboardParameters`.
* **Comparison Endpoint DoS / Upstream Rate-Limit Exhaustion:** `POST /api/compare` enforces `1 <= len(items) <= 8` strictly to prevent bulk scraping abuse against Yahoo Finance.
* **Oversized / Malicious Ledger Upload:** `POST /api/ledger/inspect` caps payload size at `MAX_LEDGER_BYTES` (`10 MB`) before parsing and delegates to `load_ledger_json()` (rejecting `NaN`/`Infinity`, invalid schema versions, and XSS payloads).
* **CORS & XSS:** CORS allowlist restricted to explicit localhost dev origins (`http://localhost:5173`, `http://127.0.0.1:5173`); React renders all API strings as text nodes (never `dangerouslySetInnerHTML`).
* **Zero Secrets:** No API keys, broker credentials, or `.env` values are ever returned by API endpoints or bundled into `frontend/`.

---

## 7. Open Questions
1. **Manter ou remover o Streamlit antigo?** A proposta padrão desta spec é **manter** `src/dashboard/app.py` e seus testes intactos durante a Fase 008 (garantindo zero regressão) e adicionar o novo Terminal em `src/api/` + `frontend/`. Você prefere manter assim ou já remover o Streamlit antigo?
2. **Gráficos secundários (Equity, Drawdown, Histograma):** Usar **TradingView Lightweight Charts** para Candlesticks + EMA + Volume + Equity + Drawdown e **SVG/HTML nativo leve** para o Heatmap Mensal e Histograma de Distribuição (mantendo o bundle super rápido e visualmente 100% coeso, sem bloat de bibliotecas pesadas). Tudo bem seguir assim?
3. **Execução unificada:** Além de rodar `uvicorn` + `vite` em dev, quer que o FastAPI também sirva automaticamente o `frontend/dist` quando compilado (assim basta um único comando `uvicorn src.api.app:app` no dia a dia)? *(Padrão proposto: sim.)*

---

## 8. Assumptions Made
* Node.js `v24.14.0` e npm `11.9.0` estão disponíveis localmente e serão usados para o projeto `frontend/`.
* `fastapi`, `uvicorn[standard]`, `python-multipart` e `httpx` serão adicionados ao `requirements.txt` e instalados no `venv` existente.
* O backend FastAPI reutiliza 100% da lógica de domínio existente (`DashboardService`, `YFinanceDataProvider`, `EMACrossoverStrategy`, `RiskManager`, `PaperTradingRunner`, `load_ledger_json`) sem duplicar regras de negócio.
* Todos os testes de backend (`pytest`) rodam 100% offline com providers mockados/in-memory, mantendo a suíte determinística e rápida.

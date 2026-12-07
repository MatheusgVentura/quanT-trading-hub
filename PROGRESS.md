# PROGRESS.md - Estado Atual e Rastreamento Dinâmico

Documento dinâmico contendo o estado atual, decisões ativas e próximos passos do projeto.

---

## Estado atual
* **Fases concluídas:** 000 (Setup/SDD), 001 (Data), 002 (Backtest), 003 (Strategy EMA), 004 (Risk & Kill-Switch), 005 (Execution & Paper Trading), 006 (Dashboard Streamlit), 007 (YFinance Placeholder Fix), 008 (Quant Terminal UI + FastAPI).
* **Fase ativa:** Nenhuma (Fase `008-quant-terminal-ui` concluída; aguardando próxima especificação).
* **Branch:** `main` | **Qualidade:** Suíte verde (`ruff`, `mypy --strict`, `pytest`, `tsc --noEmit`, `vite build`).

## Em andamento
* Nenhuma tarefa pendente em `specs/008-quant-terminal-ui/tasks.md` (Tasks 8.1–8.7 concluídas).

## Próximos passos
1. Definir próxima fase (ex.: novas estratégias RSI/Bollinger/Donchian, Walk-Forward Analysis ou simulação de Monte Carlo).

## Decisões ativas
* **Metodologia:** SDD estrito (tríade `spec.md`, `plan.md`, `tasks.md` antes de qualquer código).
* **Padrão de Qualidade:** Python 3.10+, `mypy --strict`, `ruff` e testes vinculados aos ACs (`test_acXX_...`) + TypeScript strict (`tsc --noEmit`).
* **Dados (007):** `YFinanceDataProvider` remove barras trailing incompletas (`Volume <= 0` e OHLC `<= 0`/NaN) com warning sanitizado antes do `OHLCVValidator`.
* **Estratégia EMA:** 9/21 diário (`1d`), sinais `{0, 1}`, taxa B3 0,03%, warm-up recortado.
* **Risco (004):** R$ 100, risco estrito 2%/trade (`allow_min_lot_override=False`), Stop/Trailing 5% no fechamento (`Close -> t+1`), Swing Trade bloqueando saídas voluntárias em $D_0$, Kill-Switch (2% diário / >500ms / 10% DD).
* **Execução (005):** `SimulatedPaperBroker` (B3 `'F'`, 0,03% fee, JSON atômico) + `RestSandboxBroker` (stdlib `urllib`/HMAC), `liquidate_on_halt=True`.
* **Quant Terminal (008):** Backend `FastAPI` (`src/api/`) + analytics puros (`src/dashboard/analytics.py`) + SPA `React/Vite/Tailwind v4` + `TradingView Lightweight Charts` (`frontend/`), servido unificado via `uvicorn src.api.app:app`.

## Bloqueios e Apontamentos
* Nenhum bloqueio ativo.

## Entregas concluídas (últimas 5)
1. **Fase 8 / Tasks 8.1–8.7 (Quant Terminal UI):** Backend FastAPI (`src/api/`), analytics puros (`src/dashboard/analytics.py`), SPA dark graphite (`frontend/`) com Lightweight Charts (Candles/EMA/Volume/Markers/Equity/DD), Trade Log exportável, Heatmap Mensal + Histograma, Comparador Multi-Ativo/EMA e Ledger Inspector.
2. **Fase 7 / Tasks 7.1–7.3 (Fix YFinance Placeholder):** Sanitização de barras trailing incompletas em `src/data/yfinance_provider.py` + 8 testes e validação ao vivo `ITUB4.SA`.
3. **Fase 6 / Tasks 6.7–6.8 (Integração & Docs):** Testes E2E sem rede (`tests/integration/test_dashboard_pipeline.py`) e fechamento da Fase 6.
4. **Fase 6 / Task 6.6 (UI Streamlit):** `src/dashboard/{components.py, app.py, __init__.py}` + suíte `AppTest`.
5. **Fase 6 / Task 6.5 (Plotly Charts):** 4 builders puros em `src/dashboard/charts.py` (96% cov).

# PROGRESS.md - Estado Atual e Rastreamento Dinâmico

Documento dinâmico contendo o estado atual, decisões ativas e próximos passos do projeto.

---

## Estado atual
* **Fases concluídas:** 000 (Setup/SDD), 001 (Data), 002 (Backtest), 003 (Strategy EMA), 004 (Risk & Kill-Switch), 005 (Execution & Paper Trading), 006 (Dashboard Streamlit/Plotly), 007 (YFinance Placeholder Bar Fix).
* **Fase ativa:** Nenhuma (Fase `007-yfinance-placeholder-bar-fix` concluída; próxima: rework completo de UI/UX do dashboard).
* **Branch:** `main` | **Qualidade:** Suíte verde (`ruff`, `mypy --strict`, `pytest` — 349 testes, 94% cov).

## Em andamento
* Nenhuma tarefa pendente em `specs/007-yfinance-placeholder-bar-fix/tasks.md` (Tasks 7.1–7.3 concluídas).

## Próximos passos
1. Especificar (SDD) o rework completo de UI/UX do dashboard (`008-...`).

## Decisões ativas
* **Metodologia:** SDD estrito (tríade `spec.md`, `plan.md`, `tasks.md` antes de qualquer código).
* **Padrão de Qualidade:** Python 3.10+, `mypy --strict`, `ruff` e testes vinculados aos ACs (`test_acXX_...`).
* **Dados (007):** `YFinanceDataProvider` remove barras trailing incompletas (`Volume <= 0` e OHLC `<= 0`/NaN) com warning sanitizado antes do `OHLCVValidator`, preservando rejeição estrita em corrupções históricas.
* **Estratégia EMA:** 9/21 diário (`1d`), sinais `{0, 1}`, taxa B3 0,03%, warm-up recortado.
* **Risco (004):** R$ 100, risco estrito 2%/trade (`allow_min_lot_override=False`), Stop/Trailing 5% no fechamento (`Close -> t+1`), Swing Trade bloqueando saídas voluntárias em $D_0$, Kill-Switch (2% diário auto-reset / >500ms e 10% DD reset manual).
* **Execução (005):** `SimulatedPaperBroker` (B3 `'F'`, 0,03% fee, JSON atômico opcional) + `RestSandboxBroker` (stdlib `urllib`/HMAC), `liquidate_on_halt=True`, zero novas deps.
* **Dashboard (006):** Tema Obsidian Terminal (`src/dashboard/theme.py`), pipeline offline-testável (`DashboardService`), gráficos Plotly e inspetor seguro de ledger JSON (`<= 10 MB`, anti-XSS/traversal).

## Bloqueios e Apontamentos
* Nenhum bloqueio ativo.

## Entregas concluídas (últimas 5)
1. **Fase 7 / Tasks 7.1–7.3 (Fix YFinance Placeholder):** Sanitização de barras trailing incompletas (`_strip_trailing_placeholder_bars`) em `src/data/yfinance_provider.py`, 8 novos testes (unitários + integração `DashboardService`) e verificação ao vivo `ITUB4.SA` (`3y`).
2. **Fase 6 / Tasks 6.7–6.8 (Integração & Docs):** Testes E2E sem rede (`tests/integration/test_dashboard_pipeline.py`), atualização do `README.md` e fechamento dos quality gates da Fase 6.
3. **Fase 6 / Task 6.6 (UI Streamlit):** `src/dashboard/{components.py, app.py, __init__.py}`, fixes de inicialização única e ícones Material Symbols, + suíte `AppTest`.
4. **Fase 6 / Task 6.5 (Plotly Charts):** 4 builders puros (`build_price_ema_figure`, `build_equity_comparison_figure`, `build_drawdown_figure`, `build_capital_allocation_figure`) em `src/dashboard/charts.py` (96% cov).
5. **Fase 6 / Task 6.4 (Service & Ledger):** `DashboardService` (Data + EMA + Risk Overlay + Paper R$ 100) e leitor seguro `load_ledger_json` em `src/dashboard/service.py`.

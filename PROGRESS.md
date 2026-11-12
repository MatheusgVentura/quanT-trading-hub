# PROGRESS.md - Estado Atual e Rastreamento Dinâmico

Documento dinâmico contendo o estado atual, decisões ativas e próximos passos do projeto.

---

## Estado atual
* **Fases concluídas:** 000 (Setup/SDD), 001 (Data), 002 (Backtest), 003 (Strategy EMA), 004 (Risk & Kill-Switch), 005 (Execution & Paper Trading), 006 (Dashboard Streamlit/Plotly).
* **Fase ativa:** Nenhuma (Fase `006-dashboard` concluída; aguardando próxima especificação).
* **Branch:** `main` | **Qualidade:** Suíte verde (`ruff`, `mypy --strict`, `pytest`).

## Em andamento
* Nenhuma tarefa pendente em `specs/006-dashboard/tasks.md` (Tasks 6.1–6.8 concluídas).

## Próximos passos
1. Definir próxima funcionalidade/correção em nova spec (incluindo apontamento de barra zerada em `src/data/`).

## Decisões ativas
* **Metodologia:** SDD estrito (tríade `spec.md`, `plan.md`, `tasks.md` antes de qualquer código).
* **Padrão de Qualidade:** Python 3.10+, `mypy --strict`, `ruff` e testes vinculados aos ACs (`test_acXX_...`).
* **Estratégia EMA:** 9/21 diário (`1d`), sinais `{0, 1}`, taxa B3 0,03%, warm-up recortado.
* **Risco (004):** R$ 100, risco estrito 2%/trade (`allow_min_lot_override=False`), Stop/Trailing 5% no fechamento (`Close -> t+1`), Swing Trade bloqueando saídas voluntárias em $D_0$, Kill-Switch (2% diário auto-reset / >500ms e 10% DD reset manual).
* **Execução (005):** `SimulatedPaperBroker` (B3 `'F'`, 0,03% fee, JSON atômico opcional) + `RestSandboxBroker` (stdlib `urllib`/HMAC), `liquidate_on_halt=True`, zero novas deps.
* **Dashboard (006):** Tema Obsidian Terminal (`src/dashboard/theme.py`), pipeline offline-testável (`DashboardService`), gráficos Plotly e inspetor seguro de ledger JSON (`<= 10 MB`, anti-XSS/traversal).

## Bloqueios e Apontamentos
* **Apontamento (Fase 1 — `src/data/yfinance_provider.py`):** Em períodos rápidos sem `end_date`, o `yf.download` pode incluir barra incompleta do pregão atual (`Open=High=Low=0, Volume=0`), disparando `DataValidationError` no `OHLCVValidator`. Avaliar filtro dessa barra placeholder em tarefa dedicada da Fase 1.

## Entregas concluídas (últimas 5)
1. **Fase 6 / Tasks 6.7–6.8 (Integração & Docs):** Testes E2E sem rede (`tests/integration/test_dashboard_pipeline.py`), atualização do `README.md` e fechamento dos quality gates da Fase 6.
2. **Fase 6 / Task 6.6 (UI Streamlit):** `src/dashboard/{components.py, app.py, __init__.py}`, fixes de inicialização única e ícones Material Symbols, + suíte `AppTest`.
3. **Fase 6 / Task 6.5 (Plotly Charts):** 4 builders puros (`build_price_ema_figure`, `build_equity_comparison_figure`, `build_drawdown_figure`, `build_capital_allocation_figure`) em `src/dashboard/charts.py` (96% cov).
4. **Fase 6 / Task 6.4 (Service & Ledger):** `DashboardService` (Data + EMA + Risk Overlay + Paper R$ 100) e leitor seguro `load_ledger_json` em `src/dashboard/service.py`.
5. **Fase 6 / Tasks 6.1–6.3 (Base, Contratos & Tema):** `streamlit` + `plotly`, `exceptions.py`, `models.py` e design system `theme.py` (100% cov).

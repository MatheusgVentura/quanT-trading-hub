# quanT-trading-hub 📈 🤖

Hub quantitativo modular em Python para engenharia de bots de trading, motor de backtesting com fricção e taxas da B3, gerenciamento de risco e execução em sandbox/paper trading.

Construído com base na metodologia **Spec-Driven Development (SDD)** e arquitetura de software limpa (*Clean Architecture* / desacoplamento por contratos).

---

## 📌 Visão Geral da Arquitetura

O projeto divide-se em pipelines desacoplados para garantir que estratégias, dados, risco e execução funcionem de forma modular e independente:

```
┌─────────────────────────────────┐
│     1. Módulo de Dados          │ ── Ingestão, sanitização OHLCV e cache Parquet
└────────────────┬────────────────┘
                 │
                 ▼
┌─────────────────────────────────┐
│     2. Motor de Backtest        │ ── Simulação sem look-ahead bias e custos B3
└────────────────┬────────────────┘
                 │
                 ▼
┌─────────────────────────────────┐
│     3. Gestão de Risco          │ ── Sizing, disjuntores (Kill-Switch) e limites
└────────────────┬────────────────┘
                 │
                 ▼
┌─────────────────────────────────┐
│     4. Execução / Sandbox       │ ── Roteador de ordens (Paper Trading -> Real)
└─────────────────────────────────┘
```

---

## 🚀 Funcionalidades Principais

* **Ingestão e Validação Rigorosa de Dados (`src/data/`):**
  * Suporte nativo a ativos da B3 (ex: `ITUB4.SA`, `PETR4.SA`) via Yahoo Finance.
  * Quality gate de dados (`OHLCVValidator`): checagem de tipos, colunas, física de preços ($High \ge Low$, $Close > 0$) e volume não-negativo.
  * Cache local determinístico em **Parquet** com suporte a TTL (tempo de expiração).
  * Desacoplamento via interface formal (`IDataProvider`).
* **Motor de Backtesting Institucional (`src/backtest/`):**
  * Proteção nativa contra *Look-Ahead Bias* (`.shift(1)`).
  * Desconto realístico de custos da B3 (emolumentos e taxa de liquidação ~0,03% por giro).
  * Métricas quantitativas completas: CAGR, Sharpe Ratio, Volatilidade Anualizada, Max Drawdown e Profit Factor.
* **Governança com Spec-Driven Development (SDD):**
  * Especificações técnicas documentadas em [`specs/`](specs/) antes da implementação de código.
  * Testes unitários com Mocks e cobertura mínima de 85%.
  * Tipagem estática rigorosa com `mypy`.

---

## 🛠️ Stack Tecnológica

* **Linguagem:** Python 3.10+
* **Manipulação de Séries Temporais:** `pandas`, `numpy`
* **Persistência de Dados:** `pyarrow` (Parquet)
* **Coleta de Mercado:** `yfinance`
* **Terminal Quant Institucional (`src/api/` + `frontend/`):** `fastapi`, `uvicorn`, `react`, `vite`, `tailwindcss`, `lightweight-charts`
* **Dashboard Legado:** `streamlit`, `plotly`
* **Qualidade e Testes:** `pytest`, `pytest-cov`, `mypy`, `ruff`

---

## 💻 Instalação e Execução

### 1. Clonar o repositório
```bash
git clone https://github.com/MatheusgVentura/quanT-trading-hub.git
cd quanT-trading-hub
```

### 2. Configurar o ambiente virtual
```powershell
# Windows (PowerShell)
py -3.10 -m venv venv
.\venv\Scripts\Activate.ps1
```

### 3. Instalar as dependências
```bash
pip install -r requirements.txt
```

### 4. Configurar variáveis de ambiente (Opcional)
```bash
cp .env.example .env
```

### 5. Executar o Terminal Quant Institucional (Fase 8 — Recomendado)
```powershell
# 1) Compilar o frontend React/Vite (apenas na primeira vez ou após alterações)
cd frontend
npm install
npm run build
cd ..

# 2) Subir o servidor unificado FastAPI (API + Terminal SPA em http://127.0.0.1:8000)
.\venv\Scripts\uvicorn.exe src.api.app:app --host 127.0.0.1 --port 8000
```

Para desenvolvimento com hot-reload (dois terminais):
```powershell
# Terminal 1 (API):
.\venv\Scripts\uvicorn.exe src.api.app:app --reload --port 8000

# Terminal 2 (Frontend Vite em http://127.0.0.1:5173):
cd frontend && npm run dev
```

### 6. Executar o Dashboard Legado Streamlit (Fase 6)
```powershell
# Com o ambiente virtual ativado
streamlit run src/dashboard/app.py
```

---

## 🧪 Executando os Testes e Validações

```powershell
# Formatação e linting
ruff check .
ruff format --check .

# Checagem de tipagem estática estrita
mypy --strict src tests

# Executar a suíte de testes com cobertura
pytest --cov=src -v
```

---

## 🗺️ Roadmap de Desenvolvimento

- [x] **Fase 0:** Setup de Governança (SDD, `CLAUDE.md`, `AGENTS.md`)
- [x] **Fase 1:** Módulo de Infraestrutura de Dados e Validação (`src/data/`)
- [x] **Fase 2:** Motor de Backtesting Vetorizado e Métricas de Risco (`src/backtest/`)
- [x] **Fase 3:** Interface de Estratégias e Estratégia de Médias Móveis (`src/strategies/`)
- [x] **Fase 4:** Gestão de Risco e Kill-Switch (`src/risk/`)
- [x] **Fase 5:** Paper Trading e Execução em Sandbox (`src/execution/`)
- [x] **Fase 6:** Dashboard Interativo Web (Streamlit / Plotly)
- [x] **Fase 7:** Sanitização de Barra Trailing Incompleta do Yahoo Finance (`src/data/`)
- [x] **Fase 8:** Terminal Quant Institucional (`FastAPI` + `React/Vite/Tailwind` + `TradingView Lightweight Charts`)

---

## 📜 Licença

Distribuído sob a licença MIT. Veja `LICENSE` para mais informações.

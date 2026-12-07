import { fmtBrl, fmtNum, fmtPct } from "../lib/format";
import type { AnalyzeResponse } from "../types/terminal";
import { InfoTooltip } from "./InfoTooltip";

interface KpiTapeProps {
  data: AnalyzeResponse;
}

interface MetricCellProps {
  label: string;
  value: string;
  sub?: string;
  tone?: "bull" | "bear" | "neutral";
  tooltipTitle: string;
  tooltipDesc: string;
  tooltipHow?: string;
}

function MetricCell({
  label,
  value,
  sub,
  tone = "neutral",
  tooltipTitle,
  tooltipDesc,
  tooltipHow,
}: MetricCellProps) {
  const colorClass =
    tone === "bull"
      ? "text-[#00C076]"
      : tone === "bear"
        ? "text-[#F6465D]"
        : "text-[#E6E8EC]";

  return (
    <div className="px-3 py-2 border-r border-[#22262F] last:border-r-0 min-w-[148px] flex-1">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#8B93A1] truncate">
          {label}
        </span>
        <InfoTooltip
          title={tooltipTitle}
          description={tooltipDesc}
          howToRead={tooltipHow}
        />
      </div>
      <div
        className={`font-mono text-sm font-semibold tabular-nums mt-0.5 ${colorClass}`}
      >
        {value}
      </div>
      {sub && (
        <div className="font-mono text-[10px] text-[#8B93A1] tabular-nums truncate">
          {sub}
        </div>
      )}
    </div>
  );
}

export function KpiTape({ data }: KpiTapeProps) {
  const risk = data.kpis.risk_managed;
  const base = data.kpis.baseline;
  const paper = data.kpis.paper;
  const diffVsBh = risk.total_return_pct - risk.benchmark_return_pct;

  return (
    <section
      aria-label="Principais Indicadores de Desempenho"
      className="border-b border-[#22262F] bg-[#111317] flex overflow-x-auto shrink-0"
    >
      <MetricCell
        label="Retorno c/ Proteção"
        value={fmtPct(risk.total_return_pct)}
        sub={`Segurar ${fmtPct(risk.benchmark_return_pct)} | Dif ${fmtPct(diffVsBh)}`}
        tone={risk.total_return_pct >= 0 ? "bull" : "bear"}
        tooltipTitle="Retorno Total com Gestão de Risco"
        tooltipDesc="Quanto a estratégia rendeu no período inteiro já aplicando Stop Loss, Stop Móvel, taxas B3 e disjuntor Kill-Switch."
        tooltipHow="Compare com 'Segurar' (Buy & Hold). Se 'Dif' for positiva, a estratégia venceu apenas comprar e esperar."
      />
      <MetricCell
        label="Retorno / Ano (CAGR)"
        value={fmtPct(risk.cagr_pct)}
        sub={`Sem prot. ${fmtPct(base.cagr_pct)} | Vol ${risk.annualized_volatility_pct.toFixed(1)}%`}
        tone={risk.cagr_pct >= 0 ? "bull" : "bear"}
        tooltipTitle="CAGR (Taxa Composta Anual)"
        tooltipDesc="Média de rendimento equivalente por ano, como se o dinheiro crescesse num ritmo constante todo ano."
        tooltipHow="Compare com a Selic/CDI (~10–14% a.a.). Vol = o quanto a estratégia oscila no ano."
      />
      <MetricCell
        label="Índice Sharpe"
        value={`${fmtNum(risk.sharpe_ratio)}`}
        sub={`Sortino ${fmtNum(risk.sortino_ratio)} | Base ${fmtNum(base.sharpe_ratio)}`}
        tone={
          risk.sharpe_ratio >= 1
            ? "bull"
            : risk.sharpe_ratio < 0
              ? "bear"
              : "neutral"
        }
        tooltipTitle="Índice Sharpe e Sortino (Retorno vs Risco)"
        tooltipDesc="Mede se o retorno compensou o susto (volatilidade) acima da renda fixa (Selic). Sortino olha apenas quedas ruins."
        tooltipHow="Abaixo de 0 = perdeu da renda fixa. Acima de 1,0 = bom. Acima de 2,0 = excelente."
      />
      <MetricCell
        label="Pior Queda (DD)"
        value={fmtPct(risk.max_drawdown_pct, false)}
        sub={`Sem proteção ${fmtPct(base.max_drawdown_pct, false)}`}
        tone="bear"
        tooltipTitle="Max Drawdown (Maior Queda do Topo ao Fundo)"
        tooltipDesc="O pior prejuízo temporário que você teria enfrentado se tivesse entrado no topo mais alto até o fundo mais baixo."
        tooltipHow="Quanto menor (mais perto de 0%), mais segura e fácil de aguentar psicologicamente."
      />
      <MetricCell
        label="Fator de Lucro"
        value={fmtNum(risk.profit_factor)}
        sub={`Acerto ${risk.win_rate_pct.toFixed(1)}% dos dias`}
        tone={
          risk.profit_factor >= 1.2
            ? "bull"
            : risk.profit_factor < 1
              ? "bear"
              : "neutral"
        }
        tooltipTitle="Profit Factor (Fator de Lucro)"
        tooltipDesc="Divide tudo que a estratégia ganhou por tudo que ela perdeu. Mostra quantos reais você ganha para cada R$ 1 perdido."
        tooltipHow="Abaixo de 1,0 = perde dinheiro. Acima de 1,3 = saudável. Acima de 1,8 = muito forte."
      />
      <MetricCell
        label="Saldo Lab (R$ 100)"
        value={fmtBrl(paper.final_equity)}
        sub={`Inicial ${fmtBrl(paper.initial_cash)} | ${fmtPct(paper.total_return_pct)}`}
        tone={paper.total_return_pct >= 0 ? "bull" : "bear"}
        tooltipTitle="Simulação Real em Ações Fracionárias (Paper)"
        tooltipDesc="Simula compra e venda de quantidades inteiras de ações no fracionário (ex.: ITUB4F) com seu capital inicial e taxas reais da B3."
        tooltipHow="Pode diferir do retorno percentual teórico porque ações inteiras não fracionam centavos."
      />
      <MetricCell
        label="Ordens / Taxas B3"
        value={`${paper.filled_orders} / ${paper.total_orders}`}
        sub={`Taxas ${fmtBrl(paper.total_fees_paid, 4)}`}
        tooltipTitle="Ordens Executadas e Custos B3"
        tooltipDesc="Total de compras e vendas realmente executadas na simulação e o total gasto com emolumentos da B3 (0,03% por giro, corretagem R$ 0 com RLP)."
        tooltipHow="Se aparecer 0 ordens, o capital inicial é muito baixo para o risco estrito de 2% por trade."
      />
    </section>
  );
}

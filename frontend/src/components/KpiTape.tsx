import { fmtBrl, fmtNum, fmtPct } from "../lib/format";
import type { AnalyzeResponse } from "../types/terminal";
import { InfoTooltip } from "./InfoTooltip";

interface KpiTapeProps {
  data: AnalyzeResponse;
  guidedMode: boolean;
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
    <div className="px-4 py-2.5 border-r border-[#22262F] last:border-r-0 min-w-[160px] flex-1">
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
        className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${colorClass}`}
      >
        {value}
      </div>
      {sub && (
        <div className="font-mono text-[11px] text-[#8B93A1] tabular-nums truncate">
          {sub}
        </div>
      )}
    </div>
  );
}

export function KpiTape({ data, guidedMode }: KpiTapeProps) {
  const risk = data.kpis.risk_managed;
  const base = data.kpis.baseline;
  const paper = data.kpis.paper;
  const diffVsBh = risk.total_return_pct - risk.benchmark_return_pct;

  if (guidedMode) {
    return (
      <section
        aria-label="Resumo Principal"
        className="border-b border-[#22262F] bg-[#111317] grid grid-cols-2 lg:grid-cols-4 shrink-0"
      >
        <MetricCell
          label="Resultado da Estratégia"
          value={fmtPct(risk.total_return_pct)}
          sub={`Segurar a ação: ${fmtPct(risk.benchmark_return_pct)}`}
          tone={risk.total_return_pct >= 0 ? "bull" : "bear"}
          tooltipTitle="Resultado da Estratégia vs Segurar"
          tooltipDesc="Percentual ganho ou perdido pela estratégia com proteção de risco no período escolhido."
          tooltipHow="Se ficar acima de 'Segurar a ação', a estratégia valeu a pena."
        />
        <MetricCell
          label="Simulação de R$ 100"
          value={fmtBrl(paper.final_equity)}
          sub={`${fmtPct(paper.total_return_pct)} (${paper.filled_orders} ordens)`}
          tone={paper.total_return_pct >= 0 ? "bull" : "bear"}
          tooltipTitle="Laboratório Real (R$ 100 no Fracionário)"
          tooltipDesc="Quanto R$ 100 teriam virado comprando e vendendo ações reais no fracionário da B3, já descontando taxas."
          tooltipHow="Acima de R$ 100 = lucro líquido real."
        />
        <MetricCell
          label="Maior Susto (Queda)"
          value={fmtPct(risk.max_drawdown_pct, false)}
          sub={`Sem proteção: ${fmtPct(base.max_drawdown_pct, false)}`}
          tone="bear"
          tooltipTitle="Pior Queda (Max Drawdown)"
          tooltipDesc="Maior queda temporária do ponto mais alto até o fundo que você teria enfrentado."
          tooltipHow="Quanto mais perto de 0%, mais tranquila e segura é a estratégia."
        />
        <MetricCell
          label="Nota de Qualidade"
          value={
            risk.profit_factor >= 1.3
              ? "Boa"
              : risk.profit_factor >= 1.0
                ? "Neutra"
                : "Fraca"
          }
          sub={`Fator de Lucro ${fmtNum(risk.profit_factor)} • Acerto ${risk.win_rate_pct.toFixed(0)}%`}
          tone={
            risk.profit_factor >= 1.3
              ? "bull"
              : risk.profit_factor < 1.0
                ? "bear"
                : "neutral"
          }
          tooltipTitle="Qualidade Geral (Fator de Lucro e Acerto)"
          tooltipDesc="O Fator de Lucro divide tudo que ganhou por tudo que perdeu. Abaixo de 1,0 significa prejuízo."
          tooltipHow="Boa = acima de 1,3 | Neutra = entre 1,0 e 1,3 | Fraca = abaixo de 1,0."
        />
      </section>
    );
  }

  return (
    <section
      aria-label="Indicadores Completos (Modo Pro)"
      className="border-b border-[#22262F] bg-[#111317] flex overflow-x-auto shrink-0"
    >
      <MetricCell
        label="Retorno c/ Proteção"
        value={fmtPct(risk.total_return_pct)}
        sub={`Segurar ${fmtPct(risk.benchmark_return_pct)} | Dif ${fmtPct(diffVsBh)}`}
        tone={risk.total_return_pct >= 0 ? "bull" : "bear"}
        tooltipTitle="Retorno Total com Gestão de Risco"
        tooltipDesc="Retorno acumulado já aplicando Stop Loss, Stop Móvel, taxas B3 e Kill-Switch."
      />
      <MetricCell
        label="CAGR (Ao Ano)"
        value={fmtPct(risk.cagr_pct)}
        sub={`Base ${fmtPct(base.cagr_pct)} | Vol ${risk.annualized_volatility_pct.toFixed(1)}%`}
        tone={risk.cagr_pct >= 0 ? "bull" : "bear"}
        tooltipTitle="Taxa Composta Anual (CAGR)"
        tooltipDesc="Rendimento anualizado equivalente no período."
      />
      <MetricCell
        label="Sharpe / Sortino"
        value={`${fmtNum(risk.sharpe_ratio)} / ${fmtNum(risk.sortino_ratio)}`}
        sub={`Base Sharpe ${fmtNum(base.sharpe_ratio)}`}
        tone={
          risk.sharpe_ratio >= 1
            ? "bull"
            : risk.sharpe_ratio < 0
              ? "bear"
              : "neutral"
        }
        tooltipTitle="Índice Sharpe e Sortino"
        tooltipDesc="Retorno ajustado ao risco acima da Selic."
        tooltipHow="Acima de 1,0 é bom; abaixo de 0 perdeu para renda fixa."
      />
      <MetricCell
        label="Max Drawdown"
        value={fmtPct(risk.max_drawdown_pct, false)}
        sub={`Sem proteção ${fmtPct(base.max_drawdown_pct, false)}`}
        tone="bear"
        tooltipTitle="Pior Queda do Topo ao Fundo"
        tooltipDesc="Maior recuo acumulado durante o período testado."
      />
      <MetricCell
        label="Fator de Lucro"
        value={fmtNum(risk.profit_factor)}
        sub={`Acerto ${risk.win_rate_pct.toFixed(1)}%`}
        tone={
          risk.profit_factor >= 1.2
            ? "bull"
            : risk.profit_factor < 1
              ? "bear"
              : "neutral"
        }
        tooltipTitle="Profit Factor"
        tooltipDesc="Razão entre ganhos brutos e perdas brutas."
      />
      <MetricCell
        label="Saldo Lab (R$ 100)"
        value={fmtBrl(paper.final_equity)}
        sub={`${fmtPct(paper.total_return_pct)} | Taxas ${fmtBrl(paper.total_fees_paid, 2)}`}
        tone={paper.total_return_pct >= 0 ? "bull" : "bear"}
        tooltipTitle="Simulação Paper B3"
        tooltipDesc="Resultado em reais no mercado fracionário."
      />
    </section>
  );
}

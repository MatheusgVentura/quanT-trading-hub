import { AlertTriangle, CheckCircle2, Info, TrendingDown } from "lucide-react";
import { fmtBrl, fmtPct } from "../lib/format";
import type { AnalyzeRequestPayload, AnalyzeResponse } from "../types/terminal";

interface GuidedDiagnosisBannerProps {
  data: AnalyzeResponse;
  params: AnalyzeRequestPayload;
  onEnableMinLot?: () => void;
}

export function GuidedDiagnosisBanner({
  data,
  params,
  onEnableMinLot,
}: GuidedDiagnosisBannerProps) {
  const risk = data.kpis.risk_managed;
  const paper = data.kpis.paper;
  const maxDdLimitPct = params.max_drawdown_pct * 100;
  const hitKillSwitchDd = Math.abs(risk.max_drawdown_pct) >= maxDdLimitPct;
  const beatBenchmark = risk.total_return_pct >= risk.benchmark_return_pct;
  const isPositive = risk.total_return_pct > 0;

  let badgeLabel = "Estratégia abaixo de Comprar e Segurar";
  let badgeTone = "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]";
  let Icon = TrendingDown;

  if (beatBenchmark && isPositive) {
    badgeLabel = "Estratégia superou Comprar e Segurar";
    badgeTone = "border-[#00C076]/40 bg-[#00C076]/10 text-[#00C076]";
    Icon = CheckCircle2;
  } else if (hitKillSwitchDd || paper.halted) {
    badgeLabel = "Proteção (Kill-Switch) travou novas operações";
    badgeTone = "border-[#F6465D]/40 bg-[#F6465D]/10 text-[#F6465D]";
    Icon = AlertTriangle;
  }

  return (
    <section
      aria-label="Resumo em Português Claro"
      className="border-b border-[#22262F] bg-[#0E1014] px-3 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2"
    >
      <div className="flex flex-wrap items-start lg:items-center gap-2.5 text-xs leading-relaxed">
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 border font-mono text-[11px] shrink-0 ${badgeTone}`}
        >
          <Icon className="w-3.5 h-3.5" />
          {badgeLabel}
        </span>

        <span className="text-[#C8CDD6]">
          Em <strong className="font-mono text-white">{data.meta.ticker}</strong>{" "}
          ({data.meta.trading_days} pregões), a estratégia com gestão de risco rendeu{" "}
          <strong
            className={`font-mono ${
              risk.total_return_pct >= 0 ? "text-[#00C076]" : "text-[#F6465D]"
            }`}
          >
            {fmtPct(risk.total_return_pct)}
          </strong>{" "}
          contra{" "}
          <strong className="font-mono text-[#E6E8EC]">
            {fmtPct(risk.benchmark_return_pct)}
          </strong>{" "}
          de apenas comprar e segurar.{" "}
          {hitKillSwitchDd && (
            <span className="text-[#F59E0B]">
              Como a queda passou do limite de {maxDdLimitPct.toFixed(0)}%, o disjuntor
              de proteção zerou e travou a estratégia (por isso a linha verde fica reta).{" "}
            </span>
          )}
          {paper.filled_orders > 0 ? (
            <span className="text-[#8B93A1]">
              No laboratório real de {fmtBrl(paper.initial_cash)} (fracionário{" "}
              <span className="font-mono">{data.meta.execution_symbol}</span>), o saldo
              foi para{" "}
              <strong
                className={`font-mono ${
                  paper.total_return_pct >= 0 ? "text-[#00C076]" : "text-[#F6465D]"
                }`}
              >
                {fmtBrl(paper.final_equity)} ({fmtPct(paper.total_return_pct)})
              </strong>{" "}
              com {paper.filled_orders} ordens e {fmtBrl(paper.total_fees_paid, 2)} em
              taxas B3.
            </span>
          ) : (
            <span className="text-[#8B93A1]">
              Nenhuma ordem foi executada no laboratório de {fmtBrl(paper.initial_cash)}{" "}
              porque o risco estrito de {(params.max_risk_per_trade_pct * 100).toFixed(0)}%
              por operação é menor que o stop de 1 ação.
            </span>
          )}
        </span>
      </div>

      {paper.filled_orders === 0 && onEnableMinLot && (
        <button
          type="button"
          onClick={onEnableMinLot}
          className="shrink-0 h-7 px-2.5 border border-[#3B82F6]/50 bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#E6E8EC] font-mono text-[11px] flex items-center gap-1.5 cursor-pointer"
        >
          <Info className="w-3 h-3 text-[#3B82F6]" />
          Liberar 1 ação (Modo Estudo)
        </button>
      )}
    </section>
  );
}

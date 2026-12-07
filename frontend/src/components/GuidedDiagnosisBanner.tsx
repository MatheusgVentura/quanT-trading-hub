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

  let verdict = `Perdeu para apenas segurar ${data.meta.ticker} (${fmtPct(risk.total_return_pct)} vs ${fmtPct(risk.benchmark_return_pct)}).`;
  let tone = "text-[#F59E0B]";
  let Icon = TrendingDown;

  if (beatBenchmark && isPositive) {
    verdict = `Superou segurar ${data.meta.ticker} (${fmtPct(risk.total_return_pct)} vs ${fmtPct(risk.benchmark_return_pct)}).`;
    tone = "text-[#00C076]";
    Icon = CheckCircle2;
  } else if (hitKillSwitchDd || paper.halted) {
    verdict = `Proteção travou em -${maxDdLimitPct.toFixed(0)}% de queda — por isso a linha verde parou de operar.`;
    tone = "text-[#F6465D]";
    Icon = AlertTriangle;
  }

  return (
    <section
      aria-label="Veredito Rápido"
      className="border-b border-[#22262F] bg-[#0E1014] px-4 py-2 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2 text-xs min-w-0">
        <Icon className={`w-4 h-4 shrink-0 ${tone}`} />
        <span className="text-[#E6E8EC] font-medium truncate">{verdict}</span>
        {paper.filled_orders === 0 && (
          <span className="hidden md:inline text-[#8B93A1] truncate">
            • 0 ordens no lab de {fmtBrl(paper.initial_cash)} (risco estrito de{" "}
            {(params.max_risk_per_trade_pct * 100).toFixed(0)}%).
          </span>
        )}
      </div>

      {paper.filled_orders === 0 && onEnableMinLot && (
        <button
          type="button"
          onClick={onEnableMinLot}
          className="shrink-0 h-6 px-2.5 border border-[#3B82F6]/50 bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#E6E8EC] font-mono text-[11px] flex items-center gap-1.5 cursor-pointer"
        >
          <Info className="w-3 h-3 text-[#3B82F6]" />
          Liberar 1 ação
        </button>
      )}
    </section>
  );
}

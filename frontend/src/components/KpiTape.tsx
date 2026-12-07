import { fmtBrl, fmtNum, fmtPct } from "../lib/format";
import type { AnalyzeResponse } from "../types/terminal";

interface KpiTapeProps {
  data: AnalyzeResponse;
}

interface MetricCellProps {
  label: string;
  value: string;
  sub?: string;
  tone?: "bull" | "bear" | "neutral";
}

function MetricCell({ label, value, sub, tone = "neutral" }: MetricCellProps) {
  const colorClass =
    tone === "bull"
      ? "text-[#00C076]"
      : tone === "bear"
        ? "text-[#F6465D]"
        : "text-[#E6E8EC]";

  return (
    <div className="px-3 py-2 border-r border-[#22262F] last:border-r-0 min-w-[130px] flex-1">
      <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C6473] truncate">
        {label}
      </div>
      <div className={`font-mono text-sm font-semibold tabular-nums mt-0.5 ${colorClass}`}>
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
  const alpha = risk.total_return_pct - risk.benchmark_return_pct;

  return (
    <section
      aria-label="Key Performance Metrics"
      className="border-b border-[#22262F] bg-[#111317] flex overflow-x-auto shrink-0"
    >
      <MetricCell
        label="Risk-Adj Return"
        value={fmtPct(risk.total_return_pct)}
        sub={`B&H ${fmtPct(risk.benchmark_return_pct)} | α ${fmtPct(alpha)}`}
        tone={risk.total_return_pct >= 0 ? "bull" : "bear"}
      />
      <MetricCell
        label="CAGR"
        value={fmtPct(risk.cagr_pct)}
        sub={`Base ${fmtPct(base.cagr_pct)} | Vol ${risk.annualized_volatility_pct.toFixed(1)}%`}
        tone={risk.cagr_pct >= 0 ? "bull" : "bear"}
      />
      <MetricCell
        label="Sharpe / Sortino"
        value={`${fmtNum(risk.sharpe_ratio)} / ${fmtNum(risk.sortino_ratio)}`}
        sub={`Base Sharpe ${fmtNum(base.sharpe_ratio)}`}
        tone={risk.sharpe_ratio >= 1 ? "bull" : risk.sharpe_ratio < 0 ? "bear" : "neutral"}
      />
      <MetricCell
        label="Max Drawdown"
        value={fmtPct(risk.max_drawdown_pct, false)}
        sub={`Base ${fmtPct(base.max_drawdown_pct, false)}`}
        tone="bear"
      />
      <MetricCell
        label="Profit Factor"
        value={fmtNum(risk.profit_factor)}
        sub={`Win Rate ${risk.win_rate_pct.toFixed(1)}%`}
        tone={risk.profit_factor >= 1.2 ? "bull" : risk.profit_factor < 1 ? "bear" : "neutral"}
      />
      <MetricCell
        label="Paper Equity"
        value={fmtBrl(paper.final_equity)}
        sub={`Init ${fmtBrl(paper.initial_cash)} | ${fmtPct(paper.total_return_pct)}`}
        tone={paper.total_return_pct >= 0 ? "bull" : "bear"}
      />
      <MetricCell
        label="Orders / B3 Fees"
        value={`${paper.filled_orders} / ${paper.total_orders}`}
        sub={`Fees ${fmtBrl(paper.total_fees_paid, 4)}`}
      />
    </section>
  );
}

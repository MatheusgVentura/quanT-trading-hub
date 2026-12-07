import { X } from "lucide-react";
import type { AnalyzeRequestPayload } from "../types/terminal";

interface ParameterDrawerProps {
  open: boolean;
  params: AnalyzeRequestPayload;
  onChangeParams: (patch: Partial<AnalyzeRequestPayload>) => void;
  onClose: () => void;
  onRun: () => void;
}

function FieldRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#1A1D24]">
      <div className="min-w-0">
        <div className="text-xs text-[#C8CDD6]">{label}</div>
        {hint && <div className="text-[10px] text-[#5C6473]">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function ParameterDrawer({
  open,
  params,
  onChangeParams,
  onClose,
  onRun,
}: ParameterDrawerProps) {
  if (!open) return null;

  const numInputClass =
    "w-24 h-7 px-2 bg-[#0A0B0D] border border-[#22262F] focus:border-[#3B82F6] focus:outline-none font-mono text-xs text-right text-[#E6E8EC] tabular-nums";

  return (
    <aside className="w-80 shrink-0 border-l border-[#22262F] bg-[#111317] flex flex-col h-full overflow-hidden">
      <div className="h-10 px-3 border-b border-[#22262F] flex items-center justify-between shrink-0">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#8B93A1]">
          Risk & Execution Parameters
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[#8B93A1] hover:text-white cursor-pointer"
          aria-label="Close parameters"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {/* Capital & Sizing */}
        <section>
          <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#5C6473] mb-1">
            Capital & Position Sizing
          </h3>
          <FieldRow label="Initial Capital (BRL)" hint="B3 fractional lab">
            <input
              type="number"
              min={10}
              max={10000000}
              step={50}
              value={params.initial_capital}
              onChange={(e) =>
                onChangeParams({ initial_capital: Number(e.target.value) || 100 })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow label="Max Risk / Trade (%)" hint="Strict cap per entry">
            <input
              type="number"
              min={0.5}
              max={100}
              step={0.5}
              value={Number((params.max_risk_per_trade_pct * 100).toFixed(2))}
              onChange={(e) =>
                onChangeParams({
                  max_risk_per_trade_pct: Math.min(
                    1,
                    Math.max(0.005, (Number(e.target.value) || 2) / 100)
                  ),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow
            label="Min-Lot Override (1 sh)"
            hint="Educational mode for R$ 100"
          >
            <input
              type="checkbox"
              checked={params.allow_min_lot_override}
              onChange={(e) =>
                onChangeParams({ allow_min_lot_override: e.target.checked })
              }
              className="w-4 h-4 accent-[#3B82F6] cursor-pointer"
            />
          </FieldRow>
        </section>

        {/* Stops & Swing Trade */}
        <section>
          <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#5C6473] mb-1">
            Stops & B3 Custody Guard
          </h3>
          <FieldRow label="Fixed Stop Loss (%)" hint="Evaluated at Close -> t+1">
            <input
              type="number"
              min={0.5}
              max={50}
              step={0.5}
              value={Number((params.stop_loss_pct * 100).toFixed(2))}
              onChange={(e) =>
                onChangeParams({
                  stop_loss_pct: Math.min(
                    0.5,
                    Math.max(0.005, (Number(e.target.value) || 5) / 100)
                  ),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow label="Trailing Stop (%)" hint="Peak-to-close trail">
            <input
              type="number"
              min={0.5}
              max={50}
              step={0.5}
              value={
                params.trailing_stop_pct !== null
                  ? Number((params.trailing_stop_pct * 100).toFixed(2))
                  : 5
              }
              onChange={(e) =>
                onChangeParams({
                  trailing_stop_pct: Math.min(
                    0.5,
                    Math.max(0.005, (Number(e.target.value) || 5) / 100)
                  ),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow
            label="Allow Day Trade"
            hint="OFF prevents XP D0 penalty"
          >
            <input
              type="checkbox"
              checked={params.allow_day_trade}
              onChange={(e) =>
                onChangeParams({ allow_day_trade: e.target.checked })
              }
              className="w-4 h-4 accent-[#F6465D] cursor-pointer"
            />
          </FieldRow>
        </section>

        {/* Kill-Switch */}
        <section>
          <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#5C6473] mb-1">
            Kill-Switch Circuit Breakers
          </h3>
          <FieldRow label="Max Daily Loss (%)" hint="Auto-resets next session">
            <input
              type="number"
              min={0.5}
              max={50}
              step={0.5}
              value={Number((params.max_daily_loss_pct * 100).toFixed(2))}
              onChange={(e) =>
                onChangeParams({
                  max_daily_loss_pct: Math.min(
                    0.5,
                    Math.max(0.005, (Number(e.target.value) || 2) / 100)
                  ),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow label="Max Drawdown (%)" hint="Hard halt / manual reset">
            <input
              type="number"
              min={1}
              max={90}
              step={1}
              value={Number((params.max_drawdown_pct * 100).toFixed(2))}
              onChange={(e) =>
                onChangeParams({
                  max_drawdown_pct: Math.min(
                    0.9,
                    Math.max(0.01, (Number(e.target.value) || 10) / 100)
                  ),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow label="Simulated Latency (ms)" hint="Limit: 500ms">
            <input
              type="number"
              min={0}
              max={2000}
              step={10}
              value={params.simulated_latency_ms}
              onChange={(e) =>
                onChangeParams({
                  simulated_latency_ms: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
        </section>

        {/* Costs & Cache */}
        <section>
          <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#5C6473] mb-1">
            Market Friction & Data
          </h3>
          <FieldRow label="B3 Fee (%)" hint="Default 0.03%">
            <input
              type="number"
              min={0}
              max={5}
              step={0.01}
              value={Number((params.b3_fee_pct * 100).toFixed(4))}
              onChange={(e) =>
                onChangeParams({
                  b3_fee_pct: Math.max(0, (Number(e.target.value) || 0) / 100),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow label="Slippage (%)" hint="Adverse fill simulation">
            <input
              type="number"
              min={0}
              max={5}
              step={0.01}
              value={Number((params.slippage_pct * 100).toFixed(4))}
              onChange={(e) =>
                onChangeParams({
                  slippage_pct: Math.max(0, (Number(e.target.value) || 0) / 100),
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow label="Local Parquet Cache" hint="Skip network on hit">
            <input
              type="checkbox"
              checked={params.use_cache}
              onChange={(e) => onChangeParams({ use_cache: e.target.checked })}
              className="w-4 h-4 accent-[#3B82F6] cursor-pointer"
            />
          </FieldRow>
        </section>
      </div>

      <div className="p-3 border-t border-[#22262F] shrink-0">
        <button
          type="button"
          onClick={onRun}
          className="w-full h-8 bg-[#E6E8EC] hover:bg-white text-[#0A0B0D] font-medium text-xs transition-colors cursor-pointer"
        >
          Apply & Re-Run Backtest
        </button>
      </div>
    </aside>
  );
}

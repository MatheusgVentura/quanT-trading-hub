import {
  Activity,
  GraduationCap,
  Play,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
} from "lucide-react";
import type {
  AnalyzeRequestPayload,
  PresetAsset,
  TelemetryData,
} from "../types/terminal";
import { InfoTooltip } from "./InfoTooltip";

interface TopCommandBarProps {
  params: AnalyzeRequestPayload;
  presets: PresetAsset[];
  periods: string[];
  telemetry: TelemetryData | null;
  loading: boolean;
  drawerOpen: boolean;
  guidedMode: boolean;
  onChangeParams: (patch: Partial<AnalyzeRequestPayload>) => void;
  onRun: () => void;
  onToggleDrawer: () => void;
  onToggleGuidedMode: (guided: boolean) => void;
}

const PERIOD_LABELS: Record<string, string> = {
  "6mo": "6M",
  "1y": "1A",
  "2y": "2A",
  "3y": "3A",
  "5y": "5A",
  "10y": "10A",
};

export function TopCommandBar({
  params,
  presets,
  periods,
  telemetry,
  loading,
  drawerOpen,
  guidedMode,
  onChangeParams,
  onRun,
  onToggleDrawer,
  onToggleGuidedMode,
}: TopCommandBarProps) {
  const isHalted = telemetry?.kill_switch_status === "HALTED";

  return (
    <header className="h-12 shrink-0 border-b border-[#22262F] bg-[#111317] px-3 flex items-center justify-between gap-3 select-none">
      {/* Left: Brand + Ticker + Presets */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-1.5 pr-3 border-r border-[#22262F]">
          <Activity className="w-4 h-4 text-[#00C076]" strokeWidth={2.2} />
          <span className="font-mono font-semibold tracking-tight text-[#E6E8EC] text-xs">
            quanT
          </span>
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#5C6473] border border-[#22262F] px-1 py-0.5">
            B3
          </span>
        </div>

        {/* Custom Ticker Input */}
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={params.ticker}
            onChange={(e) =>
              onChangeParams({ ticker: e.target.value.toUpperCase() })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") onRun();
            }}
            aria-label="Código do ativo"
            className="w-24 h-7 px-2 bg-[#0A0B0D] border border-[#22262F] focus:border-[#3B82F6] focus:outline-none font-mono text-xs text-[#E6E8EC] uppercase"
            placeholder="ITUB4.SA"
          />
          <div className="hidden xl:flex items-center border border-[#22262F] bg-[#0A0B0D]">
            {presets.map((asset) => {
              const active = params.ticker === asset.ticker;
              return (
                <button
                  key={asset.ticker}
                  type="button"
                  onClick={() => onChangeParams({ ticker: asset.ticker })}
                  title={`${asset.label} (${asset.sector})`}
                  className={`h-7 px-2 font-mono text-[11px] transition-colors cursor-pointer ${
                    active
                      ? "bg-[#22262F] text-white font-medium"
                      : "text-[#8B93A1] hover:text-[#E6E8EC] hover:bg-[#16191F]"
                  }`}
                >
                  {asset.ticker.replace(".SA", "")}
                </button>
              );
            })}
          </div>
        </div>

        {/* Period Segmented Selector */}
        <div className="hidden md:flex items-center border border-[#22262F] bg-[#0A0B0D]">
          {periods.slice(0, 6).map((p) => {
            const active = params.period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() =>
                  onChangeParams({ period: p, start_date: null, end_date: null })
                }
                className={`h-7 px-2 font-mono text-[11px] uppercase transition-colors cursor-pointer ${
                  active
                    ? "bg-[#22262F] text-white font-medium"
                    : "text-[#8B93A1] hover:text-[#E6E8EC] hover:bg-[#16191F]"
                }`}
              >
                {PERIOD_LABELS[p] ?? p}
              </button>
            );
          })}
        </div>

        {/* Inline EMA Fast / Slow */}
        <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-[#22262F]">
          <span className="text-[11px] font-mono text-[#8B93A1] flex items-center gap-0.5">
            EMA
            <InfoTooltip
              title="Médias Móveis (EMA Rápida / Lenta)"
              description="A estratégia compara a média de curto prazo (azul) com a de longo prazo (amarela). Compra quando a rápida cruza acima da lenta e vende quando cruza abaixo."
              howToRead="Padrão clássico: 9 / 21 dias. Números menores operam mais vezes; maiores filtram ruído."
            />
          </span>
          <input
            type="number"
            min={2}
            max={250}
            value={params.fast_period}
            onChange={(e) =>
              onChangeParams({
                fast_period: Math.max(2, Number(e.target.value) || 2),
              })
            }
            aria-label="Período da média rápida"
            className="w-12 h-7 px-1.5 bg-[#0A0B0D] border border-[#22262F] focus:border-[#3B82F6] focus:outline-none font-mono text-xs text-[#3B82F6] text-right tabular-nums"
          />
          <span className="text-[#5C6473] font-mono">/</span>
          <input
            type="number"
            min={3}
            max={252}
            value={params.slow_period}
            onChange={(e) =>
              onChangeParams({
                slow_period: Math.max(3, Number(e.target.value) || 3),
              })
            }
            aria-label="Período da média lenta"
            className="w-12 h-7 px-1.5 bg-[#0A0B0D] border border-[#22262F] focus:border-[#F59E0B] focus:outline-none font-mono text-xs text-[#F59E0B] text-right tabular-nums"
          />
        </div>
      </div>

      {/* Right: Mode Toggle + Telemetry Pill + Risk Drawer + Run */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Guided vs Pro Toggle */}
        <div
          className="hidden sm:flex items-center border border-[#22262F] bg-[#0A0B0D]"
          title="Alterne entre Modo Guiado (com explicações para iniciantes) e Modo Pro (terminal compacto)"
        >
          <button
            type="button"
            onClick={() => onToggleGuidedMode(true)}
            className={`h-7 px-2 flex items-center gap-1 font-mono text-[11px] cursor-pointer transition-colors ${
              guidedMode
                ? "bg-[#22262F] text-[#00C076] font-medium"
                : "text-[#8B93A1] hover:text-[#E6E8EC]"
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Guiado</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleGuidedMode(false)}
            className={`h-7 px-2 flex items-center gap-1 font-mono text-[11px] cursor-pointer transition-colors ${
              !guidedMode
                ? "bg-[#22262F] text-white font-medium"
                : "text-[#8B93A1] hover:text-[#E6E8EC]"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Pro</span>
          </button>
        </div>

        {telemetry && (
          <div
            className={`hidden md:flex items-center gap-1.5 h-7 px-2.5 border font-mono text-[11px] tabular-nums ${
              isHalted
                ? "border-[#F6465D]/50 bg-[#F6465D]/10 text-[#F6465D]"
                : "border-[#00C076]/30 bg-[#00C076]/10 text-[#00C076]"
            }`}
            title={
              isHalted
                ? `Disjuntor acionado (${telemetry.halt_reason}): novas ordens bloqueadas.`
                : `Proteção Kill-Switch ativa | Código fracionário: ${telemetry.execution_symbol}`
            }
          >
            {isHalted ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>{isHalted ? "TRAVADO" : "ATIVO"}</span>
            <span className="text-[#5C6473]">|</span>
            <span className="text-[#8B93A1]">
              {telemetry.observed_latency_ms.toFixed(0)}ms
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleDrawer}
          className={`h-7 px-2.5 border flex items-center gap-1.5 text-xs transition-colors cursor-pointer ${
            drawerOpen
              ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
              : "border-[#22262F] bg-[#0A0B0D] text-[#8B93A1] hover:text-[#E6E8EC] hover:border-[#2F3542]"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Risco e Config</span>
        </button>

        <button
          type="button"
          onClick={onRun}
          disabled={loading}
          className="h-7 px-3 bg-[#E6E8EC] hover:bg-white disabled:opacity-50 text-[#0A0B0D] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>{loading ? "Rodando..." : "Simular"}</span>
        </button>
      </div>
    </header>
  );
}

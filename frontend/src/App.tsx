import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CandlestickChart,
  FileJson2,
  GitCompareArrows,
  ListOrdered,
} from "lucide-react";
import { ComparatorTab } from "./components/ComparatorTab";
import { EquityDrawdownPanel } from "./components/EquityDrawdownPanel";
import { GuidedDiagnosisBanner } from "./components/GuidedDiagnosisBanner";
import { KpiTape } from "./components/KpiTape";
import { LedgerInspectorTab } from "./components/LedgerInspectorTab";
import { MarketChartPanel } from "./components/MarketChartPanel";
import { MonthlyHeatmapTab } from "./components/MonthlyHeatmapTab";
import { ParameterDrawer } from "./components/ParameterDrawer";
import { TopCommandBar } from "./components/TopCommandBar";
import { TradeLogTab } from "./components/TradeLogTab";
import { fetchPresets, runAnalyze } from "./lib/api";
import type {
  AnalyzeRequestPayload,
  AnalyzeResponse,
  PresetAsset,
} from "./types/terminal";

type WorkspaceTab = "chart" | "trades" | "monthly" | "compare" | "ledger";
type ChartFocus = "price" | "equity" | "drawdown";

const DEFAULT_PARAMS: AnalyzeRequestPayload = {
  ticker: "ITUB4.SA",
  period: "3y",
  start_date: null,
  end_date: null,
  fast_period: 9,
  slow_period: 21,
  initial_capital: 100.0,
  b3_fee_pct: 0.0003,
  slippage_pct: 0.0,
  max_risk_per_trade_pct: 0.02,
  allow_min_lot_override: false,
  stop_loss_pct: 0.05,
  trailing_stop_pct: 0.05,
  max_daily_loss_pct: 0.02,
  max_drawdown_pct: 0.1,
  max_latency_ms: 500.0,
  allow_day_trade: false,
  simulated_latency_ms: 45.0,
  use_cache: true,
};

export function App() {
  const [params, setParams] = useState<AnalyzeRequestPayload>(DEFAULT_PARAMS);
  const [presets, setPresets] = useState<PresetAsset[]>([]);
  const [periods, setPeriods] = useState<string[]>([
    "6mo",
    "1y",
    "2y",
    "3y",
    "5y",
  ]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chart");
  const [chartFocus, setChartFocus] = useState<ChartFocus>("price");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guidedMode, setGuidedMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyzeResponse | null>(null);

  const executeAnalysis = useCallback(
    async (overrideParams?: AnalyzeRequestPayload) => {
      const target = overrideParams ?? params;
      setLoading(true);
      setError(null);
      try {
        const res = await runAnalyze(target);
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Falha ao executar simulação."
        );
      } finally {
        setLoading(false);
      }
    },
    [params]
  );

  useEffect(() => {
    void fetchPresets()
      .then((res) => {
        setPresets(res.assets);
        setPeriods(res.periods);
      })
      .catch(() => {
        // Fallback presets already in state
      });
    void executeAnalysis(DEFAULT_PARAMS);
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void executeAnalysis();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [executeAnalysis]);

  const handleChangeParams = (
    patch: Partial<AnalyzeRequestPayload>,
    autoRun = false
  ) => {
    const next = { ...params, ...patch };
    setParams(next);
    if (autoRun) {
      void executeAnalysis(next);
    }
  };

  const handleEnableMinLot = () => {
    const updated: AnalyzeRequestPayload = {
      ...params,
      allow_min_lot_override: true,
    };
    setParams(updated);
    void executeAnalysis(updated);
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    {
      id: "chart",
      label: "Gráficos",
      icon: <CandlestickChart className="w-3.5 h-3.5" />,
    },
    {
      id: "trades",
      label: `Trades${data ? ` (${data.trade_summary.total_trades})` : ""}`,
      icon: <ListOrdered className="w-3.5 h-3.5" />,
    },
    {
      id: "monthly",
      label: "Meses",
      icon: <BarChart3 className="w-3.5 h-3.5" />,
    },
    {
      id: "compare",
      label: "Comparar",
      icon: <GitCompareArrows className="w-3.5 h-3.5" />,
    },
    {
      id: "ledger",
      label: "Ledger JSON",
      icon: <FileJson2 className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0A0B0D] text-[#E6E8EC] overflow-hidden">
      <TopCommandBar
        params={params}
        presets={presets}
        periods={periods}
        telemetry={data?.telemetry ?? null}
        loading={loading}
        drawerOpen={drawerOpen}
        guidedMode={guidedMode}
        onChangeParams={handleChangeParams}
        onRun={() => void executeAnalysis()}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onToggleGuidedMode={setGuidedMode}
      />

      {data && <KpiTape data={data} guidedMode={guidedMode} />}

      {data && guidedMode && (
        <GuidedDiagnosisBanner
          data={data}
          params={params}
          onEnableMinLot={handleEnableMinLot}
        />
      )}

      {/* Workspace Tabs Strip */}
      <nav className="h-9 shrink-0 border-b border-[#22262F] bg-[#0E1014] px-4 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center h-full">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-full px-3 flex items-center gap-1.5 font-mono text-[11px] border-b-2 transition-colors cursor-pointer shrink-0 ${
                  active
                    ? "border-[#E6E8EC] text-white font-medium bg-[#111317]"
                    : "border-transparent text-[#8B93A1] hover:text-[#E6E8EC]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Single-chart focus switcher in Simples mode */}
        {activeTab === "chart" && guidedMode && data && (
          <div className="flex items-center border border-[#22262F] bg-[#0A0B0D] shrink-0">
            {(
              [
                ["price", "Preço e Sinais"],
                ["equity", "Evolução R$ 100"],
                ["drawdown", "Queda (Drawdown)"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setChartFocus(id)}
                className={`h-6 px-2.5 font-mono text-[10px] cursor-pointer transition-colors ${
                  chartFocus === id
                    ? "bg-[#22262F] text-white font-medium"
                    : "text-[#8B93A1] hover:text-[#E6E8EC]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </nav>

      {/* Main Content + Optional Parameter Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main className="flex-1 min-w-0 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="border border-[#F6465D]/40 bg-[#F6465D]/10 px-3 py-2 font-mono text-xs text-[#F6465D] flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-[10px] underline ml-4 cursor-pointer"
              >
                fechar
              </button>
            </div>
          )}

          {loading && !data && (
            <div className="h-64 border border-[#22262F] bg-[#111317] flex items-center justify-center font-mono text-xs text-[#8B93A1]">
              Carregando histórico da B3...
            </div>
          )}

          {activeTab === "chart" && data && (
            guidedMode ? (
              <div>
                {chartFocus === "price" && (
                  <MarketChartPanel
                    ticker={data.meta.ticker}
                    fastPeriod={data.meta.fast_period}
                    slowPeriod={data.meta.slow_period}
                    candles={data.candles}
                    markers={data.markers}
                    tall
                  />
                )}
                {chartFocus === "equity" && (
                  <EquityDrawdownPanel
                    equitySeries={data.equity_series}
                    drawdownSeries={data.drawdown_series}
                    view="equity"
                  />
                )}
                {chartFocus === "drawdown" && (
                  <EquityDrawdownPanel
                    equitySeries={data.equity_series}
                    drawdownSeries={data.drawdown_series}
                    view="drawdown"
                  />
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <MarketChartPanel
                  ticker={data.meta.ticker}
                  fastPeriod={data.meta.fast_period}
                  slowPeriod={data.meta.slow_period}
                  candles={data.candles}
                  markers={data.markers}
                />
                <EquityDrawdownPanel
                  equitySeries={data.equity_series}
                  drawdownSeries={data.drawdown_series}
                  view="both"
                />
              </div>
            )
          )}

          {activeTab === "trades" && data && (
            <TradeLogTab
              ticker={data.meta.ticker}
              trades={data.trade_log}
              summary={data.trade_summary}
              onEnableMinLot={handleEnableMinLot}
            />
          )}

          {activeTab === "monthly" && data && (
            <MonthlyHeatmapTab
              monthly={data.monthly_returns}
              distribution={data.return_distribution}
            />
          )}

          {activeTab === "compare" && <ComparatorTab baseParams={params} />}

          {activeTab === "ledger" && <LedgerInspectorTab />}
        </main>

        <ParameterDrawer
          open={drawerOpen}
          params={params}
          onChangeParams={(p) => handleChangeParams(p, false)}
          onClose={() => setDrawerOpen(false)}
          onRun={() => void executeAnalysis()}
        />
      </div>
    </div>
  );
}

export default App;

import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  LineSeries,
  createChart,
  type Time,
} from "lightweight-charts";
import { Play } from "lucide-react";
import { runCompare } from "../lib/api";
import { fmtBrl, fmtNum, fmtPct } from "../lib/format";
import type {
  AnalyzeRequestPayload,
  CompareResponse,
} from "../types/terminal";

interface ComparatorTabProps {
  baseParams: AnalyzeRequestPayload;
}

const SERIES_COLORS = [
  "#00C076",
  "#3B82F6",
  "#F59E0B",
  "#F6465D",
  "#A78BFA",
  "#06B6D4",
  "#EC4899",
  "#E6E8EC",
];

export function ComparatorTab({ baseParams }: ComparatorTabProps) {
  const [mode, setMode] = useState<"assets" | "ema_pairs">("assets");
  const [tickersInput, setTickersInput] = useState(
    "ITUB4.SA, PETR4.SA, VALE3.SA, WEGE3.SA"
  );
  const [emaPairsInput, setEmaPairsInput] = useState(
    "5/13, 9/21, 12/26, 20/50"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompareResponse | null>(null);
  const chartRef = useRef<HTMLDivElement | null>(null);

  const handleRunCompare = async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === "assets") {
        const tickers = tickersInput
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        const res = await runCompare({
          mode: "assets",
          base: baseParams,
          tickers,
        });
        setResult(res);
      } else {
        const pairs = emaPairsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((pairStr) => {
            const [f, sl] = pairStr.split("/").map((n) => Number(n.trim()));
            return { fast: f, slow: sl };
          });
        const res = await runCompare({
          mode: "ema_pairs",
          base: baseParams,
          ema_pairs: pairs,
        });
        setResult(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na comparação.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !result || result.items.length === 0) return;

    const chart = createChart(el, {
      layout: {
        background: { type: ColorType.Solid, color: "#0A0B0D" },
        textColor: "#8B93A1",
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "#151820" },
        horzLines: { color: "#151820" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#22262F" },
      timeScale: { borderColor: "#22262F", timeVisible: false },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    result.items.forEach((item, idx) => {
      const series = chart.addSeries(LineSeries, {
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        lineWidth: 2,
        priceLineVisible: false,
      });
      series.setData(
        item.normalized_equity.map((pt) => ({
          time: pt.time as Time,
          value: pt.value,
        }))
      );
    });

    chart.timeScale().fitContent();

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({
          width: Math.floor(entry.contentRect.width),
          height: Math.floor(entry.contentRect.height),
        });
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [result]);

  return (
    <div className="space-y-3">
      {/* Control Bar */}
      <div className="border border-[#22262F] bg-[#111317] p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center border border-[#22262F] bg-[#0A0B0D]">
          <button
            type="button"
            onClick={() => setMode("assets")}
            className={`h-7 px-3 font-mono text-[11px] cursor-pointer ${
              mode === "assets"
                ? "bg-[#22262F] text-white font-medium"
                : "text-[#8B93A1] hover:text-[#E6E8EC]"
            }`}
          >
            Várias Ações (B3)
          </button>
          <button
            type="button"
            onClick={() => setMode("ema_pairs")}
            className={`h-7 px-3 font-mono text-[11px] cursor-pointer ${
              mode === "ema_pairs"
                ? "bg-[#22262F] text-white font-medium"
                : "text-[#8B93A1] hover:text-[#E6E8EC]"
            }`}
          >
            Várias Médias EMA ({baseParams.ticker})
          </button>
        </div>

        {mode === "assets" ? (
          <input
            type="text"
            value={tickersInput}
            onChange={(e) => setTickersInput(e.target.value)}
            className="flex-1 min-w-[260px] h-7 px-2.5 bg-[#0A0B0D] border border-[#22262F] focus:border-[#3B82F6] focus:outline-none font-mono text-xs text-[#E6E8EC]"
            placeholder="ITUB4.SA, PETR4.SA, VALE3.SA, WEGE3.SA (máx 8)"
          />
        ) : (
          <input
            type="text"
            value={emaPairsInput}
            onChange={(e) => setEmaPairsInput(e.target.value)}
            className="flex-1 min-w-[260px] h-7 px-2.5 bg-[#0A0B0D] border border-[#22262F] focus:border-[#3B82F6] focus:outline-none font-mono text-xs text-[#E6E8EC]"
            placeholder="5/13, 9/21, 12/26, 20/50 (máx 8)"
          />
        )}

        <button
          type="button"
          onClick={() => void handleRunCompare()}
          disabled={loading}
          className="h-7 px-3 bg-[#E6E8EC] hover:bg-white disabled:opacity-50 text-[#0A0B0D] font-mono text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3 h-3 fill-current" />
          {loading ? "Comparando..." : "Comparar Agora"}
        </button>
      </div>

      {error && (
        <div className="border border-[#F6465D]/40 bg-[#F6465D]/10 px-3 py-2 font-mono text-xs text-[#F6465D]">
          {error}
        </div>
      )}

      {!result && !loading && (
        <div className="border border-[#22262F] bg-[#111317] p-6 text-center text-xs text-[#8B93A1]">
          Escolha se quer comparar <strong className="text-[#E6E8EC]">várias ações da B3</strong> ou{" "}
          <strong className="text-[#E6E8EC]">diferentes pares de médias EMA</strong> no mesmo ativo e clique em{" "}
          <span className="font-mono text-[#E6E8EC]">Comparar Agora</span>.
        </div>
      )}

      {result && (
        <>
          {/* Overlaid Normalized Equity Chart */}
          <div className="border border-[#22262F] bg-[#0A0B0D]">
            <div className="h-9 px-3 border-b border-[#22262F] bg-[#111317] flex items-center justify-between gap-2 overflow-x-auto font-mono text-[11px]">
              <span className="uppercase tracking-wider text-[#8B93A1] shrink-0">
                Comparação de Evolução de R$ 100
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {result.items.map((item, idx) => (
                  <span
                    key={item.label}
                    className="flex items-center gap-1 text-[10px]"
                    style={{ color: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                  >
                    ● {item.label}
                  </span>
                ))}
              </div>
            </div>
            <div ref={chartRef} className="w-full h-[300px]" />
          </div>

          {/* Ranked Comparative KPI Table */}
          <div className="border border-[#22262F] bg-[#111317] overflow-x-auto">
            <table className="w-full border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#22262F] bg-[#0E1014] text-[#5C6473] text-[10px] uppercase">
                  <th className="py-2 px-3 text-left">Cenário</th>
                  <th className="py-2 px-3 text-right">Retorno</th>
                  <th className="py-2 px-3 text-right">Segurar</th>
                  <th className="py-2 px-3 text-right">Ao Ano</th>
                  <th className="py-2 px-3 text-right">Sharpe</th>
                  <th className="py-2 px-3 text-right">Pior Queda</th>
                  <th className="py-2 px-3 text-right">Fator Lucro</th>
                  <th className="py-2 px-3 text-right">Acerto %</th>
                  <th className="py-2 px-3 text-right">Trades</th>
                  <th className="py-2 px-3 text-right">Saldo R$ 100</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1D24]">
                {result.items.map((item, idx) => (
                  <tr
                    key={item.label}
                    className="hover:bg-[#16191F] transition-colors"
                  >
                    <td className="py-2 px-3 font-medium text-[#E6E8EC] flex items-center gap-2">
                      <span
                        className="w-2 h-2 inline-block shrink-0"
                        style={{
                          backgroundColor:
                            SERIES_COLORS[idx % SERIES_COLORS.length],
                        }}
                      />
                      {item.label}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-semibold ${
                        item.total_return_pct >= 0
                          ? "text-[#00C076]"
                          : "text-[#F6465D]"
                      }`}
                    >
                      {fmtPct(item.total_return_pct)}
                    </td>
                    <td className="py-2 px-3 text-right text-[#8B93A1]">
                      {fmtPct(item.benchmark_return_pct)}
                    </td>
                    <td className="py-2 px-3 text-right text-[#C8CDD6]">
                      {fmtPct(item.cagr_pct)}
                    </td>
                    <td className="py-2 px-3 text-right text-[#E6E8EC]">
                      {fmtNum(item.sharpe_ratio)}
                    </td>
                    <td className="py-2 px-3 text-right text-[#F6465D]">
                      {fmtPct(item.max_drawdown_pct, false)}
                    </td>
                    <td className="py-2 px-3 text-right text-[#C8CDD6]">
                      {fmtNum(item.profit_factor)}
                    </td>
                    <td className="py-2 px-3 text-right text-[#C8CDD6]">
                      {item.win_rate_pct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right text-[#8B93A1]">
                      {item.total_trades}
                    </td>
                    <td className="py-2 px-3 text-right text-[#E6E8EC]">
                      {fmtBrl(item.paper_final_equity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

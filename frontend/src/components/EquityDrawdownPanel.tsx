import { useEffect, useRef } from "react";
import {
  AreaSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  type Time,
} from "lightweight-charts";
import type { DrawdownPoint, EquityPoint } from "../types/terminal";

interface EquityDrawdownPanelProps {
  equitySeries: EquityPoint[];
  drawdownSeries: DrawdownPoint[];
  view?: "both" | "equity" | "drawdown";
}

export function EquityDrawdownPanel({
  equitySeries,
  drawdownSeries,
  view = "both",
}: EquityDrawdownPanelProps) {
  const eqRef = useRef<HTMLDivElement | null>(null);
  const ddRef = useRef<HTMLDivElement | null>(null);

  const showEquity = view === "both" || view === "equity";
  const showDrawdown = view === "both" || view === "drawdown";
  const chartHeight = view === "both" ? "h-[220px]" : "h-[480px]";

  useEffect(() => {
    const el = eqRef.current;
    if (!showEquity || !el || equitySeries.length === 0) return;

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

    const benchSeries = chart.addSeries(LineSeries, {
      color: "#5C6473",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
    });
    benchSeries.setData(
      equitySeries
        .filter((p) => p.benchmark !== null)
        .map((p) => ({ time: p.time as Time, value: p.benchmark as number }))
    );

    const baseSeries = chart.addSeries(LineSeries, {
      color: "#3B82F6",
      lineWidth: 1,
      priceLineVisible: false,
    });
    baseSeries.setData(
      equitySeries
        .filter((p) => p.baseline !== null)
        .map((p) => ({ time: p.time as Time, value: p.baseline as number }))
    );

    const riskSeries = chart.addSeries(LineSeries, {
      color: "#00C076",
      lineWidth: 2,
      priceLineVisible: false,
    });
    riskSeries.setData(
      equitySeries
        .filter((p) => p.risk_managed !== null)
        .map((p) => ({ time: p.time as Time, value: p.risk_managed as number }))
    );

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
  }, [equitySeries, showEquity, view]);

  useEffect(() => {
    const el = ddRef.current;
    if (!showDrawdown || !el || drawdownSeries.length === 0) return;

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

    const riskDdSeries = chart.addSeries(AreaSeries, {
      lineColor: "#F6465D",
      topColor: "rgba(246, 70, 93, 0.04)",
      bottomColor: "rgba(246, 70, 93, 0.32)",
      lineWidth: 2,
      priceLineVisible: false,
    });
    riskDdSeries.setData(
      drawdownSeries
        .filter((p) => p.risk_dd !== null)
        .map((p) => ({ time: p.time as Time, value: p.risk_dd as number }))
    );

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
  }, [drawdownSeries, showDrawdown, view]);

  return (
    <div
      className={
        view === "both" ? "grid grid-cols-1 lg:grid-cols-2 gap-3" : "block"
      }
    >
      {showEquity && (
        <div className="border border-[#22262F] bg-[#0A0B0D] flex flex-col">
          <div className="h-9 px-3 border-b border-[#22262F] bg-[#111317] flex items-center justify-between font-mono text-[11px] gap-2">
            <span className="uppercase tracking-wider text-[#8B93A1] truncate">
              Evolução de R$ 100 Investidos
            </span>
            <div className="flex items-center gap-3 text-[10px] shrink-0">
              <span className="text-[#00C076]">● Com Proteção</span>
              <span className="text-[#3B82F6]">● Sem Proteção</span>
              <span className="text-[#5C6473]">-- Segurar (B&amp;H)</span>
            </div>
          </div>
          <div ref={eqRef} className={`w-full ${chartHeight}`} />
        </div>
      )}

      {showDrawdown && (
        <div className="border border-[#22262F] bg-[#0A0B0D] flex flex-col">
          <div className="h-9 px-3 border-b border-[#22262F] bg-[#111317] flex items-center justify-between font-mono text-[11px] gap-2">
            <span className="uppercase tracking-wider text-[#8B93A1] truncate">
              Queda a partir do Topo (Drawdown %)
            </span>
            <span className="text-[10px] text-[#F6465D] shrink-0">
              ● Quanto menor, mais seguro
            </span>
          </div>
          <div ref={ddRef} className={`w-full ${chartHeight}`} />
        </div>
      )}
    </div>
  );
}

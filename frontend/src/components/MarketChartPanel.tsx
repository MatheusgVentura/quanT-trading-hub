import { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import type { CandlePoint, TradeMarkerPoint } from "../types/terminal";

interface MarketChartPanelProps {
  ticker: string;
  fastPeriod: number;
  slowPeriod: number;
  candles: CandlePoint[];
  markers: TradeMarkerPoint[];
  tall?: boolean;
}

export function MarketChartPanel({
  ticker,
  fastPeriod,
  slowPeriod,
  candles,
  markers,
  tall = false,
}: MarketChartPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<CandlePoint | null>(null);
  const [showMarkers, setShowMarkers] = useState<boolean>(true);

  const latest =
    hovered ?? (candles.length > 0 ? candles[candles.length - 1] : null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart: IChartApi = createChart(el, {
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
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "#363D4D", labelBackgroundColor: "#22262F" },
        horzLine: { color: "#363D4D", labelBackgroundColor: "#22262F" },
      },
      rightPriceScale: {
        borderColor: "#22262F",
        scaleMargins: { top: 0.08, bottom: 0.22 },
      },
      timeScale: {
        borderColor: "#22262F",
        timeVisible: false,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#00C076",
      downColor: "#F6465D",
      borderUpColor: "#00C076",
      borderDownColor: "#F6465D",
      wickUpColor: "#00C076",
      wickDownColor: "#F6465D",
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.84, bottom: 0.0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color:
          c.close >= c.open
            ? "rgba(0, 192, 118, 0.22)"
            : "rgba(246, 70, 93, 0.22)",
      }))
    );

    const emaFastSeries = chart.addSeries(LineSeries, {
      color: "#3B82F6",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    emaFastSeries.setData(
      candles
        .filter((c) => c.ema_fast !== null)
        .map((c) => ({ time: c.time as Time, value: c.ema_fast as number }))
    );

    const emaSlowSeries = chart.addSeries(LineSeries, {
      color: "#F59E0B",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    emaSlowSeries.setData(
      candles
        .filter((c) => c.ema_slow !== null)
        .map((c) => ({ time: c.time as Time, value: c.ema_slow as number }))
    );

    if (showMarkers && markers.length > 0) {
      const seriesMarkers: SeriesMarker<Time>[] = markers.map((m) => {
        if (m.action === "BUY") {
          return {
            time: m.time as Time,
            position: "belowBar",
            color: "#00C076",
            shape: "arrowUp",
            text: "C",
          };
        }
        if (m.action === "HALT") {
          return {
            time: m.time as Time,
            position: "aboveBar",
            color: "#F6465D",
            shape: "circle",
            text: "!",
          };
        }
        return {
          time: m.time as Time,
          position: "aboveBar",
          color: "#F59E0B",
          shape: "arrowDown",
          text: "V",
        };
      });
      createSeriesMarkers(candleSeries, seriesMarkers);
    }

    const byTime = new Map<string, CandlePoint>();
    for (const c of candles) byTime.set(c.time, c);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      setHovered(byTime.get(String(param.time)) ?? null);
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
  }, [candles, markers, showMarkers]);

  return (
    <div className="border border-[#22262F] bg-[#0A0B0D] flex flex-col">
      {/* Clean OHLCV + Legend + Signals Toggle */}
      <div className="h-9 px-3 border-b border-[#22262F] bg-[#111317] flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
          <span className="font-semibold text-[#E6E8EC]">{ticker}</span>
          {latest && (
            <>
              <span className="text-[#8B93A1]">{latest.time}</span>
              <span className="text-[#E6E8EC] font-medium">
                R$ {latest.close.toFixed(2)}
              </span>
              <span className="hidden md:inline text-[#5C6473]">
                Máx <span className="text-[#00C076]">{latest.high.toFixed(2)}</span>{" "}
                • Mín <span className="text-[#F6465D]">{latest.low.toFixed(2)}</span>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
          <span className="flex items-center gap-1.5 text-[#3B82F6]">
            <span className="w-2.5 h-0.5 bg-[#3B82F6] inline-block" />
            EMA {fastPeriod}
          </span>
          <span className="flex items-center gap-1.5 text-[#F59E0B]">
            <span className="w-2.5 h-0.5 bg-[#F59E0B] inline-block" />
            EMA {slowPeriod}
          </span>
          <button
            type="button"
            onClick={() => setShowMarkers((v) => !v)}
            className={`h-6 px-2 border text-[10px] cursor-pointer transition-colors ${
              showMarkers
                ? "border-[#00C076]/40 bg-[#00C076]/10 text-[#00C076]"
                : "border-[#22262F] bg-[#0A0B0D] text-[#8B93A1]"
            }`}
            title="Mostrar ou esconder as setas de Compra (C) e Venda (V) no gráfico"
          >
            Sinais: {showMarkers ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full ${tall ? "h-[480px]" : "h-[360px]"}`}
      />
    </div>
  );
}

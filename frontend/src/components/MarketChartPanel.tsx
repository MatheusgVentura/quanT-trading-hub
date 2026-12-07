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
  guidedMode: boolean;
}

export function MarketChartPanel({
  ticker,
  fastPeriod,
  slowPeriod,
  candles,
  markers,
  guidedMode,
}: MarketChartPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<CandlePoint | null>(null);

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
        scaleMargins: { top: 0.08, bottom: 0.24 },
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

    const candleData = candles.map((c) => ({
      time: c.time as Time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeries.setData(candleData);

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0.0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        value: c.volume,
        color:
          c.close >= c.open
            ? "rgba(0, 192, 118, 0.25)"
            : "rgba(246, 70, 93, 0.25)",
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

    if (markers.length > 0) {
      const seriesMarkers: SeriesMarker<Time>[] = markers.map((m) => {
        if (m.action === "BUY") {
          return {
            time: m.time as Time,
            position: "belowBar",
            color: "#00C076",
            shape: "arrowUp",
            text: `COMPRA ${m.shares}`,
          };
        }
        if (m.action === "HALT") {
          return {
            time: m.time as Time,
            position: "aboveBar",
            color: "#F6465D",
            shape: "circle",
            text: "TRAVA",
          };
        }
        return {
          time: m.time as Time,
          position: "aboveBar",
          color: "#F59E0B",
          shape: "arrowDown",
          text: "SAÍDA",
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
      const key = String(param.time);
      setHovered(byTime.get(key) ?? null);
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
  }, [candles, markers]);

  return (
    <div className="border border-[#22262F] bg-[#0A0B0D] flex flex-col">
      {/* Compact OHLCV HUD Bar */}
      <div className="h-9 px-3 border-b border-[#22262F] bg-[#111317] flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
          <span className="font-semibold text-[#E6E8EC]">{ticker}</span>
          <span className="text-[#5C6473]">DIÁRIO</span>
          {latest && (
            <>
              <span className="text-[#8B93A1]">{latest.time}</span>
              <span title="Preço de Abertura">
                <span className="text-[#5C6473]">Abert </span>
                <span className="text-[#E6E8EC]">{latest.open.toFixed(2)}</span>
              </span>
              <span title="Máxima do Dia">
                <span className="text-[#5C6473]">Máx </span>
                <span className="text-[#00C076]">{latest.high.toFixed(2)}</span>
              </span>
              <span title="Mínima do Dia">
                <span className="text-[#5C6473]">Mín </span>
                <span className="text-[#F6465D]">{latest.low.toFixed(2)}</span>
              </span>
              <span title="Preço de Fechamento">
                <span className="text-[#5C6473]">Fech </span>
                <span className="text-[#E6E8EC] font-medium">
                  {latest.close.toFixed(2)}
                </span>
              </span>
              <span className="hidden md:inline" title="Volume Negociado">
                <span className="text-[#5C6473]">Vol </span>
                <span className="text-[#8B93A1]">
                  {Math.round(latest.volume).toLocaleString("pt-BR")}
                </span>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums shrink-0">
          <span className="flex items-center gap-1.5 text-[#3B82F6]">
            <span className="w-2.5 h-0.5 bg-[#3B82F6] inline-block" />
            Média Rápida ({fastPeriod})
            {latest?.ema_fast !== null && latest?.ema_fast !== undefined
              ? ` ${latest.ema_fast.toFixed(2)}`
              : ""}
          </span>
          <span className="flex items-center gap-1.5 text-[#F59E0B]">
            <span className="w-2.5 h-0.5 bg-[#F59E0B] inline-block" />
            Média Lenta ({slowPeriod})
            {latest?.ema_slow !== null && latest?.ema_slow !== undefined
              ? ` ${latest.ema_slow.toFixed(2)}`
              : ""}
          </span>
        </div>
      </div>

      {guidedMode && (
        <div className="px-3 py-1.5 border-b border-[#1A1D24] bg-[#0E1014] text-[11px] text-[#8B93A1] flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <strong className="text-[#00C076] font-mono">▲ COMPRA</strong> =
            entrada quando a linha azul cruza acima da amarela
          </span>
          <span>
            <strong className="text-[#F59E0B] font-mono">▼ SAÍDA</strong> =
            encerramento por sinal ou stop
          </span>
          <span>
            Use a roda do mouse para dar zoom e arraste para navegar no tempo
          </span>
        </div>
      )}

      <div ref={containerRef} className="w-full h-[380px]" />
    </div>
  );
}

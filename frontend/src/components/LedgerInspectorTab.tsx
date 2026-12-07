import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  type Time,
} from "lightweight-charts";
import { Upload } from "lucide-react";
import { inspectLedgerFile } from "../lib/api";
import { fmtBrl, fmtPct } from "../lib/format";
import type { LedgerInspectResponse } from "../types/terminal";

export function LedgerInspectorTab() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledger, setLedger] = useState<LedgerInspectResponse | null>(null);
  const chartRef = useRef<HTMLDivElement | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const data = await inspectLedgerFile(file);
      setLedger(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao inspecionar o arquivo JSON."
      );
      setLedger(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !ledger || ledger.equity_series.length === 0) return;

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

    const bench = chart.addSeries(LineSeries, {
      color: "#5C6473",
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
    });
    bench.setData(
      ledger.equity_series.map((p) => ({
        time: p.time as Time,
        value: p.benchmark_equity,
      }))
    );

    const eq = chart.addSeries(LineSeries, {
      color: "#00C076",
      lineWidth: 2,
      priceLineVisible: false,
    });
    eq.setData(
      ledger.equity_series.map((p) => ({
        time: p.time as Time,
        value: p.equity,
      }))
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
  }, [ledger]);

  return (
    <div className="space-y-3">
      {/* Upload Dropzone */}
      <label className="border border-dashed border-[#2F3542] hover:border-[#3B82F6] bg-[#111317] p-6 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors">
        <Upload className="w-5 h-5 text-[#8B93A1]" />
        <div className="font-mono text-xs text-[#E6E8EC]">
          {loading
            ? "Validando arquivo JSON de Paper Trading..."
            : "Clique ou arraste um arquivo JSON de Ledger salvo pela CLI (máx. 10 MB)"}
        </div>
        <div className="font-mono text-[10px] text-[#5C6473]">
          Permite auditar simulações salvas em disco com validação estrita de segurança
        </div>
        <input
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
      </label>

      {error && (
        <div className="border border-[#F6465D]/40 bg-[#F6465D]/10 px-3 py-2 font-mono text-xs text-[#F6465D]">
          {error}
        </div>
      )}

      {ledger && (
        <>
          {/* Summary Strip */}
          <div className="border border-[#22262F] bg-[#111317] grid grid-cols-2 sm:grid-cols-6 divide-x divide-[#22262F] font-mono tabular-nums">
            <div className="p-2.5">
              <div className="text-[10px] uppercase text-[#5C6473]">Ativo</div>
              <div className="text-xs font-semibold text-[#E6E8EC]">
                {ledger.summary.ticker} ({ledger.telemetry.execution_symbol})
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase text-[#5C6473]">Saldo Final</div>
              <div className="text-xs font-semibold text-[#00C076]">
                {fmtBrl(ledger.summary.final_equity)}
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase text-[#5C6473]">Retorno</div>
              <div
                className={`text-xs font-semibold ${
                  ledger.summary.total_return_pct >= 0
                    ? "text-[#00C076]"
                    : "text-[#F6465D]"
                }`}
              >
                {fmtPct(ledger.summary.total_return_pct)}
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase text-[#5C6473]">Pior Queda</div>
              <div className="text-xs font-semibold text-[#F6465D]">
                {fmtPct(ledger.summary.max_drawdown_pct, false)}
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase text-[#5C6473]">Ordens</div>
              <div className="text-xs font-semibold text-[#E6E8EC]">
                {ledger.summary.filled_orders} / {ledger.summary.total_orders}
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase text-[#5C6473]">Status</div>
              <div
                className={`text-xs font-semibold ${
                  ledger.summary.halted ? "text-[#F6465D]" : "text-[#00C076]"
                }`}
              >
                {ledger.summary.halted
                  ? `TRAVADO (${ledger.summary.halt_count})`
                  : "ATIVO"}
              </div>
            </div>
          </div>

          {/* Equity Replay Chart */}
          <div className="border border-[#22262F] bg-[#0A0B0D]">
            <div className="h-8 px-3 border-b border-[#22262F] bg-[#111317] flex items-center justify-between font-mono text-[11px]">
              <span className="uppercase tracking-wider text-[#8B93A1]">
                Curva de Patrimônio do Arquivo ({ledger.summary.source_name})
              </span>
              <span className="text-[10px] text-[#5C6473]">
                {ledger.summary.trading_days} pregões
              </span>
            </div>
            <div ref={chartRef} className="w-full h-[260px]" />
          </div>

          {/* Order Receipts Table */}
          <div className="border border-[#22262F] bg-[#111317] overflow-x-auto">
            <div className="h-8 px-3 border-b border-[#22262F] flex items-center font-mono text-[11px] uppercase tracking-wider text-[#8B93A1]">
              Recibos de Execução ({ledger.receipts.length})
            </div>
            <table className="w-full border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#22262F] bg-[#0E1014] text-[#5C6473] text-[10px] uppercase">
                  <th className="py-2 px-3 text-left">Código</th>
                  <th className="py-2 px-3 text-left">Lado</th>
                  <th className="py-2 px-3 text-right">Executadas</th>
                  <th className="py-2 px-3 text-right">Preço</th>
                  <th className="py-2 px-3 text-right">Taxa B3</th>
                  <th className="py-2 px-3 text-left">Status</th>
                  <th className="py-2 px-3 text-left">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1D24]">
                {ledger.receipts.map((r) => (
                  <tr key={r.broker_order_id} className="hover:bg-[#16191F]">
                    <td className="py-1.5 px-3 text-[#E6E8EC]">
                      {r.execution_symbol}
                    </td>
                    <td
                      className={`py-1.5 px-3 font-medium ${
                        r.side === "BUY" ? "text-[#00C076]" : "text-[#F6465D]"
                      }`}
                    >
                      {r.side === "BUY" ? "COMPRA" : "VENDA"}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#C8CDD6]">
                      {r.filled_shares}/{r.requested_shares}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#C8CDD6]">
                      {r.fill_price !== null ? r.fill_price.toFixed(2) : "—"}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#8B93A1]">
                      {r.b3_fee_paid.toFixed(4)}
                    </td>
                    <td className="py-1.5 px-3 text-[#8B93A1]">{r.status}</td>
                    <td className="py-1.5 px-3 text-[#5C6473]">
                      {r.filled_at ? r.filled_at.slice(0, 10) : "—"}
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

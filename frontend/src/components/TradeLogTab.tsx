import { useMemo, useState } from "react";
import { ArrowUpDown, Download } from "lucide-react";
import { downloadFile, fmtBrl, fmtPct } from "../lib/format";
import type { TradeLogSummary, TradeRecord } from "../types/terminal";

interface TradeLogTabProps {
  ticker: string;
  trades: TradeRecord[];
  summary: TradeLogSummary;
  onEnableMinLot?: () => void;
}

type FilterMode = "ALL" | "WINNERS" | "LOSERS" | "STOPS_HALTS";
type SortField = "trade_id" | "entry_date" | "holding_days" | "net_pnl" | "return_pct";

const EXIT_REASON_LABELS: Record<string, string> = {
  SIGNAL_EXIT: "Sinal EMA",
  STOP_LOSS: "Stop Loss",
  TRAILING_STOP: "Stop Móvel",
  KILL_SWITCH_HALT: "Trava Kill-Switch",
  OPEN: "Em Aberto",
};

function reasonBadgeClass(reason: string): string {
  switch (reason) {
    case "KILL_SWITCH_HALT":
      return "border-[#F6465D]/50 bg-[#F6465D]/10 text-[#F6465D]";
    case "STOP_LOSS":
    case "TRAILING_STOP":
      return "border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B]";
    case "OPEN":
      return "border-[#3B82F6]/50 bg-[#3B82F6]/10 text-[#3B82F6]";
    default:
      return "border-[#2F3542] bg-[#16191F] text-[#C8CDD6]";
  }
}

export function TradeLogTab({
  ticker,
  trades,
  summary,
  onEnableMinLot,
}: TradeLogTabProps) {
  const [filter, setFilter] = useState<FilterMode>("ALL");
  const [sortField, setSortField] = useState<SortField>("trade_id");
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const filtered = useMemo(() => {
    const base = trades.filter((t) => {
      if (filter === "WINNERS") return t.net_pnl > 0;
      if (filter === "LOSERS") return t.net_pnl <= 0;
      if (filter === "STOPS_HALTS") {
        return (
          t.exit_reason === "STOP_LOSS" ||
          t.exit_reason === "TRAILING_STOP" ||
          t.exit_reason === "KILL_SWITCH_HALT"
        );
      }
      return true;
    });
    return [...base].sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [trades, filter, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "trade_id",
      "entry_date",
      "exit_date",
      "holding_days",
      "shares",
      "entry_price",
      "exit_price",
      "gross_pnl",
      "b3_fees",
      "net_pnl",
      "return_pct",
      "exit_reason",
    ];
    const rows = filtered.map((t) =>
      [
        t.trade_id,
        t.entry_date,
        t.exit_date ?? "OPEN",
        t.holding_days,
        t.shares,
        t.entry_price,
        t.exit_price,
        t.gross_pnl,
        t.b3_fees,
        t.net_pnl,
        t.return_pct,
        t.exit_reason,
      ].join(",")
    );
    downloadFile(
      [headers.join(","), ...rows].join("\n"),
      `${ticker.replace(".", "_")}_historico_trades.csv`,
      "text/csv;charset=utf-8"
    );
  };

  const handleExportJson = () => {
    downloadFile(
      JSON.stringify({ ticker, summary, trades: filtered }, null, 2),
      `${ticker.replace(".", "_")}_historico_trades.json`,
      "application/json"
    );
  };

  return (
    <div className="space-y-3">
      {/* Dense Trade Summary Strip */}
      <div className="border border-[#22262F] bg-[#111317] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-x divide-[#22262F] font-mono tabular-nums">
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Operações</div>
          <div className="text-sm font-semibold text-[#E6E8EC]">
            {summary.total_trades}{" "}
            <span className="text-[10px] text-[#8B93A1]">
              ({summary.closed_trades}F / {summary.open_trades}A)
            </span>
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Taxa de Acerto</div>
          <div className="text-sm font-semibold text-[#E6E8EC]">
            {summary.win_rate_pct.toFixed(1)}%
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Média Ganho / Perda</div>
          <div className="text-sm font-semibold">
            <span className="text-[#00C076]">{fmtPct(summary.avg_win_pct)}</span>
            <span className="text-[#5C6473]"> / </span>
            <span className="text-[#F6465D]">{fmtPct(summary.avg_loss_pct)}</span>
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Média por Trade</div>
          <div
            className={`text-sm font-semibold ${
              summary.expectancy_brl >= 0 ? "text-[#00C076]" : "text-[#F6465D]"
            }`}
          >
            {fmtBrl(summary.expectancy_brl, 2)}
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Lucro Líquido</div>
          <div
            className={`text-sm font-semibold ${
              summary.total_net_pnl >= 0 ? "text-[#00C076]" : "text-[#F6465D]"
            }`}
          >
            {fmtBrl(summary.total_net_pnl, 2)}
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Taxas B3</div>
          <div className="text-sm font-semibold text-[#8B93A1]">
            {fmtBrl(summary.total_b3_fees, 4)}
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[10px] uppercase text-[#5C6473]">Duração Média</div>
          <div className="text-sm font-semibold text-[#E6E8EC]">
            {summary.avg_holding_days.toFixed(1)}d
          </div>
        </div>
      </div>

      {/* Controls & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center border border-[#22262F] bg-[#111317]">
          {(
            [
              ["ALL", "Todos"],
              ["WINNERS", "Lucro"],
              ["LOSERS", "Prejuízo"],
              ["STOPS_HALTS", "Stops / Travas"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-7 px-3 font-mono text-[11px] transition-colors cursor-pointer ${
                filter === key
                  ? "bg-[#22262F] text-white font-medium"
                  : "text-[#8B93A1] hover:text-[#E6E8EC]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="h-7 px-2.5 border border-[#22262F] bg-[#111317] hover:border-[#2F3542] disabled:opacity-40 text-xs font-mono text-[#C8CDD6] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Exportar CSV
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportJson}
            className="h-7 px-2.5 border border-[#22262F] bg-[#111317] hover:border-[#2F3542] disabled:opacity-40 text-xs font-mono text-[#C8CDD6] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Exportar JSON
          </button>
        </div>
      </div>

      {/* Empty State or Dense Table */}
      {trades.length === 0 ? (
        <div className="border border-[#22262F] bg-[#111317] p-6 text-center space-y-2">
          <div className="font-mono text-xs text-[#E6E8EC]">
            Nenhuma operação executada com o capital e limite de risco atuais.
          </div>
          <p className="text-xs text-[#8B93A1] max-w-lg mx-auto">
            Com R$ 100 de capital inicial e risco estrito de 2% por trade (máximo R$ 2,00
            de risco por entrada), ações cujo stop de 5% custa mais que R$ 2,00 por cota
            não permitem comprar 1 ação. Ative{" "}
            <span className="font-mono text-[#E6E8EC]">Liberar 1 Ação (Estudo)</span> ou
            aumente o capital inicial para ver todas as compras e vendas.
          </p>
          {onEnableMinLot && (
            <button
              type="button"
              onClick={onEnableMinLot}
              className="mt-2 h-7 px-3 bg-[#E6E8EC] hover:bg-white text-[#0A0B0D] font-mono text-xs font-medium cursor-pointer"
            >
              Liberar 1 Ação e Rodar Novamente
            </button>
          )}
        </div>
      ) : (
        <div className="border border-[#22262F] bg-[#111317] overflow-x-auto">
          <table className="w-full border-collapse font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#22262F] bg-[#0E1014] text-[#5C6473] text-[10px] uppercase tracking-wider">
                <th className="py-2 px-3 text-left">
                  <button
                    type="button"
                    onClick={() => toggleSort("trade_id")}
                    className="inline-flex items-center gap-1 hover:text-[#E6E8EC] cursor-pointer"
                  >
                    # <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-3 text-left">
                  <button
                    type="button"
                    onClick={() => toggleSort("entry_date")}
                    className="inline-flex items-center gap-1 hover:text-[#E6E8EC] cursor-pointer"
                  >
                    Entrada <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-3 text-left">Saída</th>
                <th className="py-2 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("holding_days")}
                    className="inline-flex items-center gap-1 hover:text-[#E6E8EC] cursor-pointer"
                  >
                    Dias <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right">Qtd</th>
                <th className="py-2 px-3 text-right">P. Compra</th>
                <th className="py-2 px-3 text-right">P. Venda</th>
                <th className="py-2 px-3 text-right">Taxas B3</th>
                <th className="py-2 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("net_pnl")}
                    className="inline-flex items-center gap-1 hover:text-[#E6E8EC] cursor-pointer"
                  >
                    Resultado <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("return_pct")}
                    className="inline-flex items-center gap-1 hover:text-[#E6E8EC] cursor-pointer"
                  >
                    Retorno % <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right">Motivo Saída</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1D24]">
              {filtered.map((t) => {
                const pos = t.net_pnl >= 0;
                return (
                  <tr
                    key={t.trade_id}
                    className="hover:bg-[#16191F] transition-colors"
                  >
                    <td className="py-1.5 px-3 text-[#5C6473]">{t.trade_id}</td>
                    <td className="py-1.5 px-3 text-[#C8CDD6]">{t.entry_date}</td>
                    <td className="py-1.5 px-3 text-[#C8CDD6]">
                      {t.exit_date ?? "EM ABERTO"}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#8B93A1]">
                      {t.holding_days}d
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#E6E8EC]">
                      {t.shares}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#C8CDD6]">
                      {t.entry_price.toFixed(2)}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#C8CDD6]">
                      {t.exit_price.toFixed(2)}
                    </td>
                    <td className="py-1.5 px-3 text-right text-[#8B93A1]">
                      {t.b3_fees.toFixed(4)}
                    </td>
                    <td
                      className={`py-1.5 px-3 text-right font-medium ${
                        pos ? "text-[#00C076]" : "text-[#F6465D]"
                      }`}
                    >
                      {fmtBrl(t.net_pnl, 2)}
                    </td>
                    <td
                      className={`py-1.5 px-3 text-right font-medium ${
                        pos ? "text-[#00C076]" : "text-[#F6465D]"
                      }`}
                    >
                      {fmtPct(t.return_pct)}
                    </td>
                    <td className="py-1.5 px-3 text-right">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[10px] border ${reasonBadgeClass(
                          t.exit_reason
                        )}`}
                      >
                        {EXIT_REASON_LABELS[t.exit_reason] ?? t.exit_reason}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { fmtPct } from "../lib/format";
import type {
  MonthlyReturnsData,
  ReturnBin,
  ReturnDistributionData,
} from "../types/terminal";

interface MonthlyHeatmapTabProps {
  monthly: MonthlyReturnsData;
  distribution: ReturnDistributionData;
}

const MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function heatCellStyle(val: number | null): React.CSSProperties {
  if (val === null || !Number.isFinite(val)) {
    return { backgroundColor: "#0D0F13", color: "#454C59" };
  }
  const intensity = Math.min(0.65, Math.max(0.08, Math.abs(val) / 12));
  if (val > 0) {
    return {
      backgroundColor: `rgba(0, 192, 118, ${intensity.toFixed(2)})`,
      color: intensity > 0.35 ? "#FFFFFF" : "#A7F3D0",
    };
  }
  if (val < 0) {
    return {
      backgroundColor: `rgba(246, 70, 93, ${intensity.toFixed(2)})`,
      color: intensity > 0.35 ? "#FFFFFF" : "#FECDD3",
    };
  }
  return { backgroundColor: "#16191F", color: "#8B93A1" };
}

export function MonthlyHeatmapTab({
  monthly,
  distribution,
}: MonthlyHeatmapTabProps) {
  const [hoveredBin, setHoveredBin] = useState<ReturnBin | null>(null);
  const maxCount = Math.max(1, ...distribution.bins.map((b) => b.count));

  return (
    <div className="space-y-4">
      {/* Year x Month Heatmap Table */}
      <div className="border border-[#22262F] bg-[#111317]">
        <div className="h-9 px-3 border-b border-[#22262F] flex items-center justify-between font-mono text-[11px]">
          <span className="uppercase tracking-wider text-[#8B93A1]">
            Mapa de Calor de Retornos Mensais (%) — Estratégia c/ Proteção
          </span>
          <span className="text-[10px] text-[#5C6473]">
            Verde = mês positivo | Vermelho = mês negativo | — = sem pregão
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#22262F] bg-[#0E1014] text-[#5C6473] text-[10px] uppercase">
                <th className="py-2 px-3 text-left">Ano</th>
                {MONTHS.map((m) => (
                  <th key={m} className="py-2 px-2 text-right">
                    {m}
                  </th>
                ))}
                <th className="py-2 px-3 text-right border-l border-[#22262F] text-[#C8CDD6]">
                  No Ano
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1D24]">
              {monthly.rows.map((row) => (
                <tr key={row.year}>
                  <td className="py-2 px-3 font-semibold text-[#E6E8EC] bg-[#111317]">
                    {row.year}
                  </td>
                  {MONTHS.map((_, idx) => {
                    const key = String(idx + 1);
                    const val = row[key] ?? null;
                    return (
                      <td
                        key={key}
                        style={heatCellStyle(val)}
                        className="py-2 px-2 text-right border-l border-[#0A0B0D]/60"
                      >
                        {val === null ? "—" : `${val > 0 ? "+" : ""}${val.toFixed(1)}%`}
                      </td>
                    );
                  })}
                  <td
                    style={heatCellStyle(row.ytd)}
                    className="py-2 px-3 text-right font-semibold border-l border-[#22262F]"
                  >
                    {fmtPct(row.ytd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Return Distribution Histogram + Tail Stats */}
      <div className="border border-[#22262F] bg-[#111317]">
        <div className="h-9 px-3 border-b border-[#22262F] flex items-center justify-between font-mono text-[11px]">
          <span className="uppercase tracking-wider text-[#8B93A1]">
            Distribuição dos Retornos Diários (Histograma)
          </span>
          <span className="text-[11px] text-[#C8CDD6] tabular-nums">
            {hoveredBin
              ? `Faixa ${hoveredBin.label}: ${hoveredBin.count} pregões`
              : "Passe o mouse nas barras para ver quantos dias caíram em cada faixa"}
          </span>
        </div>

        {/* Summary Tail Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-x divide-[#22262F] border-b border-[#22262F] font-mono tabular-nums">
          <div className="p-2.5">
            <div className="text-[10px] uppercase text-[#5C6473]">Média Diária</div>
            <div className="text-xs font-semibold text-[#E6E8EC]">
              {fmtPct(distribution.mean_pct)}
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] uppercase text-[#5C6473]">Mediana Diária</div>
            <div className="text-xs font-semibold text-[#E6E8EC]">
              {fmtPct(distribution.median_pct)}
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] uppercase text-[#5C6473]">Oscilação (Desvio)</div>
            <div className="text-xs font-semibold text-[#8B93A1]">
              {distribution.std_pct.toFixed(2)}%
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] uppercase text-[#5C6473]">Melhor Dia</div>
            <div className="text-xs font-semibold text-[#00C076]">
              {fmtPct(distribution.best_day_pct)}
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] uppercase text-[#5C6473]">Pior Dia</div>
            <div className="text-xs font-semibold text-[#F6465D]">
              {fmtPct(distribution.worst_day_pct)}
            </div>
          </div>
        </div>

        {/* Bar Chart */}
        <div className="p-4">
          {distribution.bins.length === 0 ? (
            <div className="h-44 flex items-center justify-center font-mono text-xs text-[#5C6473]">
              Nenhum pregão disponível para distribuição.
            </div>
          ) : (
            <div className="h-52 flex items-end gap-1.5 pt-4">
              {distribution.bins.map((bin, idx) => {
                const heightPct = (bin.count / maxCount) * 100;
                const midpoint = (bin.min + bin.max) / 2;
                const isPos = midpoint >= 0;
                return (
                  <div
                    key={`${bin.label}-${idx}`}
                    onMouseEnter={() => setHoveredBin(bin)}
                    onMouseLeave={() => setHoveredBin(null)}
                    className="flex-1 h-full flex flex-col justify-end items-center group cursor-crosshair"
                  >
                    <span className="font-mono text-[9px] text-[#5C6473] group-hover:text-[#E6E8EC] mb-1 tabular-nums">
                      {bin.count > 0 ? bin.count : ""}
                    </span>
                    <div
                      style={{ height: `${Math.max(2, heightPct)}%` }}
                      className={`w-full transition-opacity ${
                        isPos
                          ? "bg-[#00C076]/75 group-hover:bg-[#00C076]"
                          : "bg-[#F6465D]/75 group-hover:bg-[#F6465D]"
                      }`}
                    />
                    <span className="mt-1.5 font-mono text-[9px] text-[#5C6473] truncate max-w-full tabular-nums">
                      {bin.min.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

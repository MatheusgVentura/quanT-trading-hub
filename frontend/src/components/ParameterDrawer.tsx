import { X } from "lucide-react";
import type { AnalyzeRequestPayload } from "../types/terminal";
import { InfoTooltip } from "./InfoTooltip";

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
  tooltip,
  children,
}: {
  label: string;
  hint?: string;
  tooltip?: { title: string; description: string; howToRead?: string };
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#1A1D24]">
      <div className="min-w-0">
        <div className="text-xs text-[#C8CDD6] flex items-center gap-1">
          <span>{label}</span>
          {tooltip && (
            <InfoTooltip
              title={tooltip.title}
              description={tooltip.description}
              howToRead={tooltip.howToRead}
            />
          )}
        </div>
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
          Risco e Parâmetros da Simulação
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[#8B93A1] hover:text-white cursor-pointer"
          aria-label="Fechar painel de parâmetros"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {/* Médias Móveis (EMA) */}
        <section>
          <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#5C6473] mb-1">
            Estratégia (Cruzamento de Médias EMA)
          </h3>
          <FieldRow
            label="Média Rápida (dias)"
            hint="Linha azul no gráfico"
            tooltip={{
              title: "EMA Rápida",
              description:
                "Média exponencial de curto prazo. Quando cruza acima da lenta, gera sinal de compra.",
            }}
          >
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
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow
            label="Média Lenta (dias)"
            hint="Linha amarela no gráfico"
            tooltip={{
              title: "EMA Lenta",
              description:
                "Média exponencial de longo prazo. Funciona como referência de tendência.",
            }}
          >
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
              className={numInputClass}
            />
          </FieldRow>
        </section>

        {/* Capital & Sizing */}
        <section>
          <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#5C6473] mb-1">
            Capital e Tamanho da Mão
          </h3>
          <FieldRow
            label="Capital Inicial (R$)"
            hint="Laboratório fracionário B3"
            tooltip={{
              title: "Capital Inicial",
              description:
                "Valor em reais usado na simulação de compra e venda real de ações no mercado fracionário (ex.: ITUB4F).",
              howToRead:
                "Com R$ 100 você compra 1 a 3 ações por vez, igual ao plano inicial na XP.",
            }}
          >
            <input
              type="number"
              min={10}
              max={10000000}
              step={50}
              value={params.initial_capital}
              onChange={(e) =>
                onChangeParams({
                  initial_capital: Number(e.target.value) || 100,
                })
              }
              className={numInputClass}
            />
          </FieldRow>
          <FieldRow
            label="Risco Máx. por Trade (%)"
            hint="Quanto aceita perder por entrada"
            tooltip={{
              title: "Risco Máximo por Operação",
              description:
                "Define o percentual máximo do capital que pode ser perdido se uma operação bater no Stop Loss.",
              howToRead:
                "2% de R$ 100 = R$ 2,00 de risco máximo por operação (regra conservadora de mesa).",
            }}
          >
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
            label="Liberar 1 Ação (Estudo)"
            hint="Ignora teto de 2% p/ testar R$ 100"
            tooltip={{
              title: "Lote Mínimo (1 ação)",
              description:
                "Permite comprar pelo menos 1 ação mesmo quando 5% de stop excede R$ 2,00 (útil para estudar ações acima de R$ 40 com conta de R$ 100).",
              howToRead:
                "Ative se o Histórico de Trades vier vazio com R$ 100.",
            }}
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
            Stops e Proteção de Custódia B3
          </h3>
          <FieldRow
            label="Stop Loss Fixo (%)"
            hint="Sai se cair X% abaixo da compra"
            tooltip={{
              title: "Stop Loss Fixo",
              description:
                "Trava de segurança por operação: se o fechamento cair além desse percentual abaixo do preço de entrada, encerra no dia seguinte.",
              howToRead: "Padrão 5% protege contra quedas bruscas.",
            }}
          >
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
          <FieldRow
            label="Stop Móvel / Trailing (%)"
            hint="Protege lucro a partir do topo"
            tooltip={{
              title: "Stop Móvel (Trailing Stop)",
              description:
                "Acompanha a subida da ação e dispara saída se ela recuar X% a partir do maior preço atingido desde a compra.",
              howToRead: "Ajuda a travar parte do lucro quando a tendência vira.",
            }}
          >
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
            label="Permitir Day Trade"
            hint="DESLIGADO evita multa da XP"
            tooltip={{
              title: "Bloqueio de Day Trade (Modo Swing)",
              description:
                "Impede comprar e vender no mesmo dia (D0), evitando multa de zeragem da mesa da corretora e mantendo isenção de IR até R$ 20k/mês.",
              howToRead: "Deixe DESLIGADO para operar em custódia (Swing Trade).",
            }}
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
            Disjuntores de Emergência (Kill-Switch)
          </h3>
          <FieldRow
            label="Perda Máx. no Dia (%)"
            hint="Pausa hoje e destrava amanhã"
            tooltip={{
              title: "Limite de Perda Diária",
              description:
                "Se a carteira perder mais que esse percentual em um único pregão, o bot pausa novas compras até o dia seguinte.",
            }}
          >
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
          <FieldRow
            label="Queda Máx. Total (%)"
            hint="Trava geral do robô (10% padrão)"
            tooltip={{
              title: "Kill-Switch de Drawdown Máximo",
              description:
                "Se a carteira cair além desse limite a partir do pico, o disjuntor encerra a posição e trava o robô para evitar quebra.",
              howToRead:
                "Se a linha verde ficar reta no gráfico, significa que esse limite foi atingido.",
            }}
          >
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
          <FieldRow
            label="Latência Simulada (ms)"
            hint="Trava se passar de 500ms"
            tooltip={{
              title: "Teste de Latência de Rede",
              description:
                "Simula o atraso de resposta da corretora. Acima de 500ms o Kill-Switch bloqueia envios para evitar execuções fora de preço.",
            }}
          >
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
            Custos da Bolsa e Dados
          </h3>
          <FieldRow label="Taxa B3 (%)" hint="Padrão 0,03% por giro">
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
          <FieldRow label="Derrapagem / Slippage (%)" hint="Diferença de execução">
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
          <FieldRow label="Usar Cache Local" hint="Carregamento instantâneo">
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
          Aplicar e Rodar Simulação
        </button>
      </div>
    </aside>
  );
}

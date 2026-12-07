export interface PresetAsset {
  ticker: string;
  label: string;
  sector: string;
  default_fractional: string;
}

export interface PresetsResponse {
  assets: PresetAsset[];
  periods: string[];
}

export interface AnalyzeRequestPayload {
  ticker: string;
  start_date?: string | null;
  end_date?: string | null;
  period?: string | null;
  fast_period: number;
  slow_period: number;
  initial_capital: number;
  b3_fee_pct: number;
  slippage_pct: number;
  max_risk_per_trade_pct: number;
  allow_min_lot_override: boolean;
  stop_loss_pct: number;
  trailing_stop_pct: number | null;
  max_daily_loss_pct: number;
  max_drawdown_pct: number;
  max_latency_ms: number;
  allow_day_trade: boolean;
  simulated_latency_ms: number;
  use_cache: boolean;
}

export interface TelemetryData {
  ticker: string;
  execution_symbol: string;
  kill_switch_status: "ACTIVE" | "HALTED" | string;
  halt_reason: string;
  daily_pnl_pct: number;
  max_daily_loss_limit_pct: number;
  current_drawdown_pct: number;
  max_drawdown_limit_pct: number;
  observed_latency_ms: number;
  max_latency_limit_ms: number;
  allow_day_trade: boolean;
  open_shares: number;
  cash_balance: number;
  total_equity: number;
  last_updated: string;
}

export interface BacktestMetricsData {
  total_return_pct: number;
  benchmark_return_pct: number;
  cagr_pct: number;
  annualized_volatility_pct: number;
  sharpe_ratio: number;
  sortino_ratio: number;
  max_drawdown_pct: number;
  profit_factor: number;
  win_rate_pct: number;
  total_trades: number;
  trading_days: number;
}

export interface PaperKpisData {
  initial_cash: number;
  final_cash: number;
  final_equity: number;
  total_return_pct: number;
  benchmark_return_pct: number;
  max_drawdown_pct: number;
  realized_pnl: number;
  total_fees_paid: number;
  total_orders: number;
  filled_orders: number;
  halted: boolean;
  halt_count: number;
}

export interface CandlePoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema_fast: number | null;
  ema_slow: number | null;
  signal: number;
}

export interface TradeMarkerPoint {
  time: string;
  price: number;
  action: "BUY" | "EXIT" | "HALT" | string;
  shares: number;
  equity: number;
}

export interface EquityPoint {
  time: string;
  baseline: number | null;
  risk_managed: number | null;
  benchmark: number | null;
}

export interface DrawdownPoint {
  time: string;
  baseline_dd: number | null;
  risk_dd: number | null;
}

export interface AllocationPoint {
  time: string;
  cash: number;
  position_value: number;
  equity: number;
  benchmark_equity: number;
  drawdown_pct: number;
}

export interface TradeRecord {
  trade_id: number;
  entry_date: string;
  exit_date: string | null;
  holding_days: number;
  shares: number;
  entry_price: number;
  exit_price: number;
  gross_pnl: number;
  b3_fees: number;
  net_pnl: number;
  return_pct: number;
  exit_reason: "SIGNAL_EXIT" | "STOP_LOSS" | "TRAILING_STOP" | "KILL_SWITCH_HALT" | "OPEN" | string;
}

export interface TradeLogSummary {
  total_trades: number;
  closed_trades: number;
  open_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate_pct: number;
  avg_win_pct: number;
  avg_loss_pct: number;
  expectancy_brl: number;
  total_net_pnl: number;
  total_b3_fees: number;
  avg_holding_days: number;
}

export interface MonthlyReturnsRow {
  year: number;
  ytd: number | null;
  [month: string]: number | null;
}

export interface MonthlyReturnsData {
  years: number[];
  rows: MonthlyReturnsRow[];
}

export interface ReturnBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface ReturnDistributionData {
  bins: ReturnBin[];
  mean_pct: number;
  median_pct: number;
  std_pct: number;
  best_day_pct: number;
  worst_day_pct: number;
}

export interface OrderReceiptRow {
  broker_order_id: string;
  client_order_id: string;
  execution_symbol: string;
  side: string;
  requested_shares: number;
  filled_shares: number;
  fill_price: number | null;
  b3_fee_paid: number;
  status: string;
  submitted_at: string;
  filled_at: string | null;
  message: string;
}

export interface AnalyzeResponse {
  meta: {
    ticker: string;
    execution_symbol: string;
    fast_period: number;
    slow_period: number;
    period: string | null;
    bars: number;
    trading_days: number;
  };
  telemetry: TelemetryData;
  kpis: {
    baseline: BacktestMetricsData;
    risk_managed: BacktestMetricsData;
    paper: PaperKpisData;
  };
  candles: CandlePoint[];
  markers: TradeMarkerPoint[];
  equity_series: EquityPoint[];
  drawdown_series: DrawdownPoint[];
  allocation_series: AllocationPoint[];
  trade_log: TradeRecord[];
  trade_summary: TradeLogSummary;
  monthly_returns: MonthlyReturnsData;
  return_distribution: ReturnDistributionData;
  receipts: OrderReceiptRow[];
}

export interface CompareRequestPayload {
  mode: "assets" | "ema_pairs";
  base: AnalyzeRequestPayload;
  tickers?: string[];
  ema_pairs?: Array<{ fast: number; slow: number }>;
}

export interface ComparisonItem {
  label: string;
  ticker: string;
  fast_period: number;
  slow_period: number;
  total_return_pct: number;
  benchmark_return_pct: number;
  cagr_pct: number;
  sharpe_ratio: number;
  max_drawdown_pct: number;
  profit_factor: number;
  total_trades: number;
  win_rate_pct: number;
  paper_final_equity: number;
  normalized_equity: Array<{ time: string; value: number }>;
}

export interface CompareResponse {
  mode: "assets" | "ema_pairs";
  items: ComparisonItem[];
}

export interface LedgerInspectResponse {
  summary: {
    source_name: string;
    schema_version: number;
    ticker: string;
    initial_cash: number;
    final_cash: number;
    final_equity: number;
    total_return_pct: number;
    benchmark_return_pct: number;
    max_drawdown_pct: number;
    realized_pnl: number;
    total_fees_paid: number;
    total_orders: number;
    filled_orders: number;
    trading_days: number;
    halted: boolean;
    halt_count: number;
  };
  telemetry: TelemetryData;
  equity_series: Array<{
    time: string;
    equity: number;
    benchmark_equity: number;
    cash: number;
    position_value: number;
    drawdown_pct: number;
  }>;
  receipts: OrderReceiptRow[];
}

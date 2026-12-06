"""Provedor concreto de dados de mercado utilizando a biblioteca yfinance."""

import logging

import pandas as pd
import yfinance as yf

from src.data.cache import DataCacheManager
from src.data.exceptions import DataDownloadError, TickerNotFoundError
from src.data.interfaces import IDataProvider
from src.data.validator import OHLCVValidator

logger = logging.getLogger(__name__)

_PRICE_COLUMNS: tuple[str, ...] = ("Open", "High", "Low", "Close")
_REQUIRED_COLUMNS: tuple[str, ...] = ("Open", "High", "Low", "Close", "Volume")


def _sanitize_ticker_for_log(ticker: str) -> str:
    """Return a single-line, length-capped ticker representation safe for logging."""
    cleaned = "".join(ch for ch in str(ticker) if ch.isprintable() and ch not in "\r\n")
    return cleaned[:32]


def _extract_ohlcv_view(raw_df: pd.DataFrame, ticker: str) -> pd.DataFrame | None:
    """Extract a normalized single-level OHLCV view for placeholder inspection."""
    view = raw_df.copy()
    if isinstance(view.columns, pd.MultiIndex):
        if ticker and ticker in view.columns.get_level_values(-1):
            view = view.xs(ticker, axis=1, level=-1)
        else:
            view.columns = view.columns.get_level_values(0)

    view.columns = [str(col).strip().capitalize() for col in view.columns]
    if view.columns.duplicated().any():
        view = view.loc[:, ~view.columns.duplicated(keep="first")]

    if any(col not in view.columns for col in _REQUIRED_COLUMNS):
        return None

    return view.loc[:, list(_REQUIRED_COLUMNS)]


def _strip_trailing_placeholder_bars(
    raw_df: pd.DataFrame,
    *,
    ticker: str,
) -> pd.DataFrame:
    """Drop incomplete current-session trailing bars emitted by yfinance (OHLC <= 0 and Volume <= 0)."""
    if raw_df.empty:
        return raw_df

    view = _extract_ohlcv_view(raw_df, ticker=ticker)
    if view is None:
        return raw_df

    if isinstance(view.index, pd.DatetimeIndex):
        dt_index = view.index
    else:
        try:
            dt_index = pd.to_datetime(view.index)
        except (ValueError, TypeError):
            return raw_df

    numeric_prices = pd.DataFrame(
        {col: pd.to_numeric(view[col], errors="coerce") for col in _PRICE_COLUMNS},
        index=view.index,
    )
    numeric_volume = pd.to_numeric(view["Volume"], errors="coerce")

    has_invalid_price = numeric_prices.isna().any(axis=1) | (numeric_prices <= 0).any(
        axis=1
    )
    has_non_positive_volume = numeric_volume.isna() | (numeric_volume <= 0)
    is_placeholder = has_invalid_price & has_non_positive_volume

    chronological_positions: list[int] = (
        pd.Series(range(len(raw_df)), index=dt_index)
        .sort_index(kind="mergesort")
        .tolist()
    )

    dropped_positions: set[int] = set()
    for pos in reversed(chronological_positions):
        if bool(is_placeholder.iloc[pos]):
            dropped_positions.add(pos)
        else:
            break

    if not dropped_positions or len(dropped_positions) >= len(raw_df):
        return raw_df

    keep_positions = [pos for pos in range(len(raw_df)) if pos not in dropped_positions]
    safe_ticker = _sanitize_ticker_for_log(ticker)
    logger.warning(
        "Dropped %d trailing incomplete placeholder bar(s) for '%s' (Volume <= 0 with non-positive/missing OHLC).",
        len(dropped_positions),
        safe_ticker,
    )
    return raw_df.iloc[keep_positions]


class YFinanceDataProvider(IDataProvider):
    """Provedor de dados de mercado baseado na API do Yahoo Finance."""

    def __init__(self, cache_manager: DataCacheManager | None = None):
        """Inicializa o provedor.

        Args:
            cache_manager: Gerenciador de cache local opcional para evitar requisições repetidas.
        """
        self.cache_manager = cache_manager

    def fetch_ohlcv(
        self,
        ticker: str,
        start_date: str | None = None,
        end_date: str | None = None,
        period: str | None = "1y",
        interval: str = "1d",
    ) -> pd.DataFrame:
        """Recupera dados OHLCV históricos sanitizados e validados.

        Args:
            ticker: Símbolo do ativo (ex: 'ITUB4.SA', 'VALE3.SA').
            start_date: Data inicial 'YYYY-MM-DD' (opcional).
            end_date: Data final 'YYYY-MM-DD' (opcional).
            period: Período caso start_date não seja definido (padrão '1y').
            interval: Frequência dos candles (padrão '1d').

        Returns:
            pd.DataFrame padronizado contendo DatetimeIndex e colunas OHLCV.

        Raises:
            TickerNotFoundError: Se nenhum registro for encontrado para o ticker.
            DataValidationError: Se os dados retornados violarem regras de integridade física.
            DataDownloadError: Se houver erro de rede ou comunicação com a API.
        """
        cache_key = ""
        if self.cache_manager is not None:
            cache_key = self.cache_manager.generate_key(
                ticker=ticker,
                start_date=start_date,
                end_date=end_date,
                period=period,
                interval=interval,
            )
            cached_df = self.cache_manager.get(cache_key)
            if cached_df is not None and not cached_df.empty:
                return cached_df

        try:
            if start_date:
                raw_df = yf.download(
                    tickers=ticker,
                    start=start_date,
                    end=end_date,
                    interval=interval,
                    progress=False,
                    auto_adjust=False,
                )
            else:
                raw_df = yf.download(
                    tickers=ticker,
                    period=period,
                    interval=interval,
                    progress=False,
                    auto_adjust=False,
                )
        except Exception as exc:
            raise DataDownloadError(
                f"Falha de rede ao baixar dados para '{ticker}': {exc}"
            ) from exc

        if raw_df is None or raw_df.empty:
            raise TickerNotFoundError(
                f"Nenhum dado retornado para o ativo '{ticker}'. "
                f"Verifique se o sufixo '.SA' foi informado para ativos da B3."
            )

        sanitized_raw_df = _strip_trailing_placeholder_bars(raw_df, ticker=ticker)
        validated_df = OHLCVValidator.validate_and_clean(
            sanitized_raw_df, ticker=ticker
        )

        if self.cache_manager is not None and cache_key:
            self.cache_manager.set(cache_key, validated_df)

        return validated_df

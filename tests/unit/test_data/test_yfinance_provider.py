"""Testes unitários para o YFinanceDataProvider utilizando mocks."""

from pathlib import Path
from unittest.mock import MagicMock, patch

import pandas as pd
import pytest

from src.data.cache import DataCacheManager
from src.data.exceptions import (
    DataDownloadError,
    DataValidationError,
    TickerNotFoundError,
)
from src.data.yfinance_provider import YFinanceDataProvider


@pytest.fixture
def sample_raw_yf_df() -> pd.DataFrame:
    """Gera DataFrame no formato típico do yfinance."""
    dates = pd.date_range("2024-01-01", periods=3, freq="D")
    return pd.DataFrame(
        {
            "Open": [20.0, 20.5, 21.0],
            "High": [20.8, 21.2, 21.5],
            "Low": [19.8, 20.2, 20.7],
            "Close": [20.5, 21.0, 20.9],
            "Volume": [10000, 15000, 20000],
        },
        index=dates,
    )


@patch("yfinance.download")
def test_fetch_ohlcv_success(
    mock_download: MagicMock, sample_raw_yf_df: pd.DataFrame
) -> None:
    """Testa busca com sucesso de dados do yfinance."""
    mock_download.return_value = sample_raw_yf_df
    provider = YFinanceDataProvider()

    df = provider.fetch_ohlcv(ticker="ITUB4.SA", period="1y")

    assert not df.empty
    assert list(df.columns) == ["Open", "High", "Low", "Close", "Volume"]
    assert mock_download.called
    assert mock_download.call_args[1]["tickers"] == "ITUB4.SA"


@patch("yfinance.download")
def test_fetch_ohlcv_ticker_not_found(mock_download: MagicMock) -> None:
    """Testa erro quando ticker não retorna dados."""
    mock_download.return_value = pd.DataFrame()
    provider = YFinanceDataProvider()

    with pytest.raises(TickerNotFoundError, match="Nenhum dado retornado"):
        provider.fetch_ohlcv(ticker="INVALID.SA")


@patch("yfinance.download")
def test_fetch_ohlcv_network_failure(mock_download: MagicMock) -> None:
    """Testa erro de rede empacotado em DataDownloadError."""
    mock_download.side_effect = ConnectionError("Timeout de conexão")
    provider = YFinanceDataProvider()

    with pytest.raises(DataDownloadError, match="Falha de rede"):
        provider.fetch_ohlcv(ticker="PETR4.SA")


@patch("yfinance.download")
def test_fetch_ohlcv_cache_hit_avoids_api_call(
    mock_download: MagicMock, tmp_path: Path, sample_raw_yf_df: pd.DataFrame
) -> None:
    """Testa se cache hit previne chamada externa."""
    cache = DataCacheManager(cache_dir=str(tmp_path))
    provider = YFinanceDataProvider(cache_manager=cache)

    mock_download.return_value = sample_raw_yf_df

    # Primeira chamada: executa download e popula cache
    df1 = provider.fetch_ohlcv(ticker="WEGE3.SA", period="1y")
    assert mock_download.call_count == 1

    # Segunda chamada: deve vir do cache sem chamar yf.download novamente
    df2 = provider.fetch_ohlcv(ticker="WEGE3.SA", period="1y")
    assert mock_download.call_count == 1
    assert len(df1) == len(df2)


@patch("yfinance.download")
def test_ac01_ac02_strips_trailing_placeholder_bar_flat_columns(
    mock_download: MagicMock,
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify trailing unclosed placeholder bar (OHLC <= 0, Volume == 0) is stripped and cached cleanly."""
    dates = pd.date_range("2026-11-08", periods=4, freq="D")
    raw_df = pd.DataFrame(
        {
            "Open": [40.0, 40.5, 41.0, 0.0],
            "High": [40.8, 41.2, 41.8, 0.0],
            "Low": [39.8, 40.2, 40.7, 0.0],
            "Close": [40.5, 41.0, 41.72, 41.72],
            "Volume": [10_000, 15_000, 20_000, 0],
        },
        index=dates,
    )
    mock_download.return_value = raw_df
    cache = DataCacheManager(cache_dir=str(tmp_path))
    provider = YFinanceDataProvider(cache_manager=cache)

    with caplog.at_level("WARNING"):
        df = provider.fetch_ohlcv(ticker="ITUB4.SA", period="3y")

    assert len(df) == 3
    assert df.index[-1] == pd.Timestamp("2026-11-10")
    assert "Dropped 1 trailing incomplete placeholder bar(s)" in caplog.text

    cached = provider.fetch_ohlcv(ticker="ITUB4.SA", period="3y")
    assert mock_download.call_count == 1
    assert len(cached) == 3


@patch("yfinance.download")
def test_ac01_ac02_strips_trailing_placeholder_bars_multiindex_columns(
    mock_download: MagicMock,
) -> None:
    """Verify MultiIndex yfinance output with contiguous trailing placeholder rows is stripped."""
    dates = pd.date_range("2026-11-07", periods=5, freq="D")
    cols = pd.MultiIndex.from_tuples(
        [
            ("Open", "PETR4.SA"),
            ("High", "PETR4.SA"),
            ("Low", "PETR4.SA"),
            ("Close", "PETR4.SA"),
            ("Volume", "PETR4.SA"),
        ]
    )
    raw_df = pd.DataFrame(
        [
            [35.0, 35.8, 34.7, 35.5, 1_000_000],
            [35.5, 36.0, 35.2, 35.9, 1_200_000],
            [35.9, 36.4, 35.6, 36.1, 1_100_000],
            [0.0, 0.0, 0.0, 36.1, 0],
            [float("nan"), 0.0, 0.0, 36.1, float("nan")],
        ],
        index=dates,
        columns=cols,
    )
    mock_download.return_value = raw_df
    provider = YFinanceDataProvider()

    df = provider.fetch_ohlcv(ticker="PETR4.SA", period="3y")

    assert len(df) == 3
    assert list(df.columns) == ["Open", "High", "Low", "Close", "Volume"]
    assert df.index[-1] == pd.Timestamp("2026-11-09")


@patch("yfinance.download")
def test_ac01_ac02_strips_chronologically_trailing_placeholder_when_unsorted(
    mock_download: MagicMock,
) -> None:
    """Verify unsorted upstream rows still strip only the chronologically trailing placeholder."""
    raw_df = pd.DataFrame(
        {
            "Open": [41.0, 0.0, 40.0],
            "High": [41.8, 0.0, 40.8],
            "Low": [40.7, 0.0, 39.8],
            "Close": [41.5, 41.5, 40.5],
            "Volume": [20_000, 0, 10_000],
        },
        index=pd.to_datetime(["2026-11-09", "2026-11-10", "2026-11-08"]),
    )
    mock_download.return_value = raw_df
    provider = YFinanceDataProvider()

    df = provider.fetch_ohlcv(ticker="VALE3.SA", period="1y")

    assert len(df) == 2
    assert list(df.index) == [pd.Timestamp("2026-11-08"), pd.Timestamp("2026-11-09")]


@patch("yfinance.download")
def test_ac03_rejects_historical_zero_price_corruption(
    mock_download: MagicMock,
) -> None:
    """Verify non-trailing historical zero prices still raise DataValidationError."""
    dates = pd.date_range("2026-11-08", periods=3, freq="D")
    raw_df = pd.DataFrame(
        {
            "Open": [40.0, 0.0, 41.0],
            "High": [40.8, 0.0, 41.8],
            "Low": [39.8, 0.0, 40.7],
            "Close": [40.5, 40.5, 41.5],
            "Volume": [10_000, 0, 20_000],
        },
        index=dates,
    )
    mock_download.return_value = raw_df
    provider = YFinanceDataProvider()

    with pytest.raises(DataValidationError, match="Preços menores ou iguais a zero"):
        provider.fetch_ohlcv(ticker="ITUB4.SA", period="3y")


@patch("yfinance.download")
def test_ac03_rejects_trailing_zero_price_with_positive_volume(
    mock_download: MagicMock,
) -> None:
    """Verify trailing bar with Volume > 0 and non-positive OHLC still raises DataValidationError."""
    dates = pd.date_range("2026-11-08", periods=3, freq="D")
    raw_df = pd.DataFrame(
        {
            "Open": [40.0, 40.5, 0.0],
            "High": [40.8, 41.2, 0.0],
            "Low": [39.8, 40.2, 0.0],
            "Close": [40.5, 41.0, 41.2],
            "Volume": [10_000, 15_000, 5_000],
        },
        index=dates,
    )
    mock_download.return_value = raw_df
    provider = YFinanceDataProvider()

    with pytest.raises(DataValidationError, match="Preços menores ou iguais a zero"):
        provider.fetch_ohlcv(ticker="WEGE3.SA", period="3y")


@patch("yfinance.download")
def test_ac03_rejects_all_placeholder_feed(mock_download: MagicMock) -> None:
    """Verify feed consisting solely of placeholder rows raises DataValidationError."""
    dates = pd.date_range("2026-11-10", periods=2, freq="D")
    raw_df = pd.DataFrame(
        {
            "Open": [0.0, 0.0],
            "High": [0.0, 0.0],
            "Low": [0.0, 0.0],
            "Close": [41.72, 41.72],
            "Volume": [0, 0],
        },
        index=dates,
    )
    mock_download.return_value = raw_df
    provider = YFinanceDataProvider()

    with pytest.raises(DataValidationError, match="Preços menores ou iguais a zero"):
        provider.fetch_ohlcv(ticker="ITUB4.SA", period="3y")


@patch("yfinance.download")
def test_ac01_ac03_preserves_valid_zero_volume_trailing_bar(
    mock_download: MagicMock,
) -> None:
    """Verify trailing zero-volume bar with strictly positive OHLC prices is NOT stripped."""
    dates = pd.date_range("2026-11-08", periods=3, freq="D")
    raw_df = pd.DataFrame(
        {
            "Open": [40.0, 40.5, 41.0],
            "High": [40.8, 41.2, 41.5],
            "Low": [39.8, 40.2, 40.8],
            "Close": [40.5, 41.0, 41.2],
            "Volume": [10_000, 15_000, 0],
        },
        index=dates,
    )
    mock_download.return_value = raw_df
    provider = YFinanceDataProvider()

    df = provider.fetch_ohlcv(ticker="ITUB4.SA", period="1y")

    assert len(df) == 3
    assert df.iloc[-1]["Volume"] == 0

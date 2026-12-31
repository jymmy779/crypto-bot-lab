from pandas import DataFrame

from freqtrade.strategy import IStrategy, informative


class StrategyV0Baseline(IStrategy):
    """Chiến lược Spot long-only tối giản để kiểm chứng baseline."""

    INTERFACE_VERSION = 3
    can_short = False
    timeframe = "1h"
    process_only_new_candles = True
    trailing_stop = False
    stoploss = -0.10
    minimal_roi = {"0": 0.05}
    startup_candle_count = 250

    @informative("4h")
    def populate_indicators_4h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Tính EMA 50 trên nến 4h để làm bộ lọc xu hướng lớn."""
        # EMA chỉ dùng dữ liệu hiện tại và quá khứ, không chuẩn hóa toàn cục.
        dataframe["ema_50"] = dataframe["close"].ewm(span=50, adjust=False).mean()
        return dataframe

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Tính EMA 20 trên nến 1h cho tín hiệu vào và thoát."""
        # Tạo chỉ báo theo thứ tự thời gian bằng phép tính EMA nhân quả.
        dataframe["ema_20"] = dataframe["close"].ewm(span=20, adjust=False).mean()
        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Vào long khi giá 1h trên EMA20 và xu hướng 4h tăng."""
        # Chỉ phát tín hiệu khi cả hai khung thời gian đã có chỉ báo hợp lệ.
        entry_condition = (
            (dataframe["close"] > dataframe["ema_20"])
            & (dataframe["close_4h"] > dataframe["ema_50_4h"])
        )
        dataframe.loc[entry_condition, ["enter_long", "enter_tag"]] = (1, "trend_1h_4h")
        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Thoát long khi giá 1h xuống dưới EMA20 hoặc xu hướng 4h giảm."""
        # Thoát theo tín hiệu giá đóng cửa, với stoploss tĩnh làm giới hạn rủi ro bổ sung.
        exit_condition = (dataframe["close"] < dataframe["ema_20"]) | (
            dataframe["close_4h"] < dataframe["ema_50_4h"]
        )
        dataframe.loc[exit_condition, ["exit_long", "exit_tag"]] = (1, "trend_break")
        return dataframe

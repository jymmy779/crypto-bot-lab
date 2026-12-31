from pandas import DataFrame

from freqtrade.strategy import IStrategy, informative


class StrategyV0_1(IStrategy):
    """Baseline long-only với entry xu hướng chậm hơn và tỷ lệ ROI/stoploss 2:1."""

    INTERFACE_VERSION = 3
    can_short = False
    timeframe = "1h"
    process_only_new_candles = True
    ignore_buying_expired_candle_after = 300
    startup_candle_count = 250

    stoploss = -0.05
    minimal_roi = {"0": 0.10}
    trailing_stop = False

    plot_config = {
        "main_plot": {
            "ema_20": {"color": "blue"},
            "ema_50": {"color": "orange"},
            "ema_50_4h": {"color": "purple"},
        }
    }

    @informative("4h")
    def populate_indicators_4h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Tính EMA50 trên 4h làm bộ lọc xu hướng dài hơn."""
        # EMA chỉ tổng hợp nến hiện tại và quá khứ trên khung 4h.
        dataframe["ema_50"] = dataframe["close"].ewm(span=50, adjust=False).mean()
        return dataframe

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Tính EMA20 và EMA50 trên khung chính 1h."""
        # Hai EMA dùng cùng chuỗi close để xác định giao cắt xu hướng.
        dataframe["ema_20"] = dataframe["close"].ewm(span=20, adjust=False).mean()
        dataframe["ema_50"] = dataframe["close"].ewm(span=50, adjust=False).mean()
        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Vào long ở giao cắt EMA tăng khi EMA50 khung 4h xác nhận xu hướng."""
        # Chỉ so sánh nến hiện tại với nến liền trước; không tham chiếu dữ liệu tương lai.
        crossed_up = (dataframe["ema_20"] > dataframe["ema_50"]) & (
            dataframe["ema_20"].shift(1) <= dataframe["ema_50"].shift(1)
        )
        entry_condition = (
            crossed_up
            & (dataframe["close"] > dataframe["ema_20"])
            & (dataframe["close_4h"] > dataframe["ema_50_4h"])
        )
        dataframe.loc[entry_condition, ["enter_long", "enter_tag"]] = (1, "ema_cross_1h_4h")
        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Thoát long khi giá mất EMA50 1h hoặc bộ lọc EMA50 4h gãy."""
        # EMA50 chậm hơn EMA20 để tránh thoát chỉ vì một nhịp nhiễu ngắn trên 1h.
        exit_condition = (dataframe["close"] < dataframe["ema_50"]) | (
            dataframe["close_4h"] < dataframe["ema_50_4h"]
        )
        dataframe.loc[exit_condition, ["exit_long", "exit_tag"]] = (1, "trend_break_slow")
        return dataframe

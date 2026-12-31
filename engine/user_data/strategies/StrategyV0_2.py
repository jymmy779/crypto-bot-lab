from pandas import DataFrame

from freqtrade.strategy import IStrategy


class StrategyV0_2(IStrategy):
    """Long-only Donchian breakout using the classic 55/20 candle channels."""

    INTERFACE_VERSION = 3
    can_short = False
    timeframe = "4h"
    process_only_new_candles = True
    trailing_stop = False
    startup_candle_count = 100
    ignore_buying_expired_candle_after = 600

    minimal_roi = {"0": 100}
    stoploss = -0.10

    plot_config = {
        "main_plot": {
            "dc_high_55": {"color": "blue"},
            "dc_low_20": {"color": "orange"},
        }
    }

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Calculate prior-candle Donchian breakout and exit levels."""
        # Dùng cực trị của các nến đã đóng trước đó để tránh nhìn thấy nến hiện tại.
        dataframe["dc_high_55"] = dataframe["high"].rolling(55).max().shift(1)
        dataframe["dc_low_20"] = dataframe["low"].rolling(20).min().shift(1)
        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Enter long when price closes above the prior 55-candle high."""
        # Chỉ vào lệnh khi có khối lượng và giá đóng cửa phá kênh 55 nến.
        entry_condition = (dataframe["volume"] > 0) & (
            dataframe["close"] > dataframe["dc_high_55"]
        )
        dataframe.loc[entry_condition, ["enter_long", "enter_tag"]] = (
            1,
            "donchian_55_breakout",
        )
        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Exit long when price closes below the prior 20-candle low."""
        # Thoát khi giá đóng cửa xuyên xuống đáy 20 nến đã hoàn tất, nếu có volume.
        exit_condition = (dataframe["volume"] > 0) & (
            dataframe["close"] < dataframe["dc_low_20"]
        )
        dataframe.loc[exit_condition, ["exit_long", "exit_tag"]] = (
            1,
            "donchian_20_exit",
        )
        return dataframe

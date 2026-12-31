# BACKLOG & RESEARCH PARKING LOT (KHÔNG CODE Ở PHASE 1)

> Tài liệu này lưu giữ toàn bộ ý tưởng nâng cao từ bản đề xuất V2 để không bị mất.  
> **Cấm Codex triển khai bất kỳ mục nào dưới đây cho tới khi Phase 1 vượt Go/No-Go Gate.**

---

## 1. Kiến trúc nâng cao cho Freqtrade (sau Phase 1)

- **Exit Stack nâng cấp:** Chốt lời từng phần (`adjust_trade_position()` + `custom_exit_price()`), cắt lỗ động/bậc thang (`custom_stoploss()` + `stoploss_from_absolute()`, **tắt `trailing_stop` mặc định**), Time Stop & Signal Exit (`custom_exit()`).
- **Futures & Short:** Tách riêng cặp Futures (`BTC/USDT:USDT`), bật `can_short = True`, để Freqtrade tự tải funding rate (không cần viết lại collector funding).
- **Chạy song song Dry-run A/B:** Phải tách riêng `db_url`, `listen_port` và `bot_name` cho mỗi bot.
- **Nghiên cứu chiến thuật kiểu trader CN (loại bỏ `马丁格尔` gấp thếp & `滚仓` rolling max đòn bẩy):**
  - `插针` (wick sweep / liquidity grab): wick-to-body ratio + volume spike + OI drop + stop cứng.
  - `板块轮动` (sector rotation): relative strength so với BTC.
  - `网格交易` (grid): chỉ trong sideways regime xác nhận, có kill switch biên dưới.

## 2. Feature Bridge & Chống rò rỉ dữ liệu bắt buộc (khi mở Phase 3)

- **Định nghĩa thời gian chuẩn:**
  - `date` của Freqtrade = giờ **mở** nến UTC. Nến 1h đóng lúc `15:00` có `date = 14:00`.
  - Mọi feature ngoại lai dùng `available_at = max(published_at, ingested_at, scored_at)` (UTC).
  - Ghép bằng `pd.merge_asof` với `left_on = asof_ts` (`date + timeframe - LAG`), `right_on = available_at`, `by = "asset"`, `direction = "backward"`, `tolerance` giới hạn (tránh collector chết mà bot đọc mãi số cũ), ép cùng độ phân giải datetime (vd `datetime64[ms, UTC]` trên `pandas 3.0`), và xử lý tie-break tất định khi trùng `available_at`.
  - Áp dụng cùng 1 hằng số `LAG` cho cả backtest lẫn dry-run; ghi file tạm **cùng filesystem** rồi atomic rename kèm manifest (`schema_version`, `max_available_at`). Lưu ý kiểm chứng bind mount trên Windows khi đang đọc/ghi đè.
- **Test "đầu độc tương lai" (bắt buộc):** Sửa raw data sau mốc `T`, chạy lại exporter, assert mọi feature và tín hiệu trước `T` giống hệt 100% (vì `lookahead-analysis` không phát hiện được rò rỉ nằm sẵn trong file Feather).
- **Hạn chế FreqAI cần giải quyết trước khi train:**
  - `filter_features` trong `data_kitchen.py` loại bỏ toàn bộ dòng train chứa `NaN` ở bất kỳ feature nào → không ghép feature mới thu vài tuần vào lịch sử giá nhiều năm mà không cắt cửa sổ train hoặc thiết kế chiến lược impute/tách model phù hợp.
  - Nhãn **Triple-Barrier** đọc từ bảng ngoài sẽ mất lớp bảo vệ cắt biên train của `set_freqai_targets()`; chưa đủ nến tương lai phải trả `NaN` (không trả `0`).
  - Chia train/test nội bộ phải tính đến **purge / embargo** khi nhãn chồng lấn thời gian.
  - `FeatureBucket` phải **append-only** (cấm upsert ghi đè lịch sử khi đổi model/glossary).
- **Schema mở rộng (Phase 2–3):**
  - `ItemScore`: unique theo `(rawItemId, asset, modelVersion, promptVersion, glossaryVersion)`, lưu raw response & status, đồng bộ enum `eventType` (`macro`, `hack_exploit`, `regulation`, `narrative_shill`, `derivative_stress`, `whale_flow`, `otc_flow`).
  - `Outcome`: tách 1 dòng cho mỗi `(itemScoreId, horizon)` (`1h` | `24h` | `7d`), có `status` (`pending` | `done` | `no_price`) và xác định **nguồn giá rõ ràng cho Node.js** trước khi bật job.
  - `SourceScoreSnapshot(sourceId, asOfUtc)`: lưu lịch sử điểm uy tín theo thời điểm, cấm ghi đè `Source.rollingScore`.
  - `ExperimentRun` + `TradeCandidate`: unique theo `(runId, pair, timeframe, side, candleOpenUtc)`, dùng **cùng 1 hàm gán nhãn** cho mọi trạng thái (`filled`, `model_reject`, `slot_full`, `unfilled`).
  - `DerivativeSnapshot`: bổ sung `period`, `ingestedAtUtc`, xác minh timestamp là đầu hay cuối chu kỳ.
  - `P2pOtcSnapshot`: bổ sung `venue`, `fxSource`, `fxTsUtc`, `filterVersion`, đưa `venue` vào khóa unique.

## 3. Cổng kiểm chứng pháp lý, ToS & chất lượng NLP (trước khi mở dữ liệu ngoài)

- **Telegram:** Không đưa vào AI/ML trước khi tự đọc trực tiếp Terms of Service & API Terms hiện hành của Telegram.
- **CN News & Tiếng lóng (`利好出尽是利空`, `诱多`, `洗盘`, `出货`, `喊单`):**
  - **Cấm backfill điểm LLM cho tin cũ** (nguy cơ LLM nhớ kết quả từ dữ liệu huấn luyện). Ưu tiên model local ghim version để tái lập.
  - Gate đánh giá phải đo **precision/recall trên tập gán nhãn tay** (cần người đọc hiểu tiếng Trung tham gia), không dùng "JSON hợp lệ ≥ 98%" làm tiêu chí chất lượng.
  - Chống đếm kép khi tin tiếng Trung dịch lại tin tiếng Anh (dedup xuyên ngôn ngữ).
  - Coi giả thuyết "dùng ngược `喊单`" là giả thuyết cần kiểm chứng, chưa phải quy tắc.
- **P2P/OTC USDT-CNY (`场外溢价`):**
  - Chỉ đọc (read-only), không tự giao dịch fiat. Tự kiểm tra tính pháp lý/ToS tại thời điểm mở lại, kiểm tra nguồn tỷ giá USD/CNY cập nhật đủ nhanh (tránh premium giả) và chấp nhận chưa có lịch sử để backtest.
- **X (Twitter) & Reddit:** Không dùng Free API/Nitter/RSS.app X/Reddit public API cũ đã ngừng năm 2026; nếu thử Playwright thì phải chấp nhận rủi ro khóa nick phụ và đứt gãy.
- **Ghi chú nguồn Fear & Greed:** Tự xác minh trực tiếp phạm vi lịch sử miễn phí của Alternative.me và endpoint `/api/v3/global` của CoinGecko Demo trước khi viết collector (giữ 2 `sourceCode` tách biệt).

- Verified from refs/freqtrade/docs/configuration.md: reduce_df_footprint is a top-level config option, defaults to false, and is not inside freqai.
- Verified from refs/freqtrade/freqtrade/freqai/data_kitchen.py: filter_features converts +/-inf to NaN; training drops rows with NaN in features or labels; prediction/backtesting preserves row count, fills feature NaN with 0, and sets do_predict = 0 for affected rows.

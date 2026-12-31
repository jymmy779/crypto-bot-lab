# PHASE 1 SPEC — Baseline Dry-Run & Raw Collector tối thiểu

> **Trạng thái:** Bản chốt sau phản biện V2 (`2026-12-31`)  
> **Mục tiêu:** Dựng pipeline chạy sạch, kiểm toán được bias, chạy dry-run liên tục trên Linux VPS và tích lũy raw data hợp lệ trước khi nghĩ đến ML/AI hay dữ liệu mạng xã hội.  
> **Thời gian dự trù:** 3–4 tuần.

---

## 1. Phạm vi (In Scope) vs Ngoài phạm vi (Out of Scope)

### In Scope (CHỈ làm đúng những mục này)

1. **Engine (`engine/`):**
   - Chạy Freqtrade `2026.11` qua Docker (không fork).
   - **Thị trường & cặp giao dịch:** Spot, **chỉ Long** (`can_short = False`), 2 cặp `BTC/USDT` và `ETH/USDT` (sàn Binance).
   - **Khung thời gian:** Khung chính `1h`, khung tham chiếu `4h` (dùng `@informative` hoặc cơ chế chuẩn được xác nhận trong `refs/freqtrade/`).
   - **Dữ liệu lịch sử:** Tải từ `2023-01-01` đến hiện tại để đủ dữ liệu cho nến khởi động (`startup_candle_count`), in-sample và out-of-sample (xác nhận chính xác cờ CLI `download-data` trong `refs/freqtrade/`).
   - **Chiến lược `StrategyV0Baseline`:** Luật đơn giản, dễ hiểu, dễ đối chiếu backtest vs dry-run: dùng **stoploss tĩnh** + tín hiệu vào/thoát rõ ràng trên nến đã đóng (`1h` + lọc xu hướng `4h`). **Chưa dùng** Partial TP, ATR dynamic stop, FreqAI hay Hyperopt.
   - **Chế độ vận hành:** Dev & backtest trên Windows local; treo `dry-run` liên tục trên **Linux VPS** (Docker, FreqUI bind `127.0.0.1:8080`, xem qua SSH tunnel).
2. **Collector (`collector/` — Node.js + TypeScript + PostgreSQL + Prisma):**
   - **Chỉ thu thập và lưu dữ liệu thô (raw), CHƯA nối vào chiến lược:**
     - RSS tin tức crypto **tiếng Anh** (ví dụ RSS biên tập công khai CoinDesk/Cointelegraph/Decrypt và/hoặc CryptoPanic RSS công khai — tự verify từng feed trả XML hợp lệ khi code).
     - **Fear & Greed Index** snapshot hàng ngày — **lưu tách rõ `source`**, tuyệt đối không trộn chỉ số từ CoinGecko (`/api/v3/global`) với Alternative.me vào cùng một chuỗi giá trị.
   - **Không** chạy LLM chấm điểm, **không** cào P2P/CN/Telegram/X, **không** tạo Feature Bridge Feather trong Phase 1.

### Out of Scope (đã dời sang `docs/BACKLOG_RESEARCH.md`)

- FreqAI, Triple-Barrier, Meta-Labeling, Feature Bridge Feather, LLM scoring, từ điển tiếng lóng CN, tin CN, Telegram, X/Playwright/FxTwitter, P2P/OTC, Futures Short, Partial TP, ATR trailing stop, Grid/Wick/Sector Rotation, chạy song song Dry-run A/B.

---

## 2. Cấu trúc thư mục tối thiểu Phase 1

```text
crypto-bot-lab/
├── AGENTS.md
├── .gitignore
├── docs/
│   ├── PHASE1_SPEC.md
│   └── BACKLOG_RESEARCH.md
├── refs/freqtrade/                 # Gitignored (--depth 1)
├── engine/
│   ├── docker-compose.yml
│   └── user_data/
│       ├── config.example.json     # dry_run: true, BTC/USDT & ETH/USDT, 1h
│       └── strategies/
│           └── StrategyV0Baseline.py
└── collector/
    ├── package.json
    ├── tsconfig.json
    ├── prisma/schema.prisma
    └── src/
        ├── sources/                # rss-en.ts, fear-greed.ts
        ├── jobs/                   # scheduler + retry/backoff + checkpoint
        └── index.ts
```

---

## 3. Yêu cầu Schema Prisma tối thiểu cho Phase 1

Thiết kế phải chừa sẵn kỷ luật chống rò rỉ dữ liệu & idempotency cho giai đoạn sau (không cần dựng sẵn bảng ML/P2P):

- **`Source`:** `id`, `code` (`@unique`), `name`, `kind` (`RSS_EN` | `FEAR_GREED`), `enabled`, `lastFetchAtUtc`, `checkpointJson` (lưu mốc crawl/cursor). **Không** thêm cột `rollingScore` ghi đè tại đây.
- **`RawItem`:**
  - `id`, `sourceId`, `externalId`, `contentHash` (`@index`, **KHÔNG `@unique`** để không làm mất bài đăng lại từ nguồn khác).
  - `url`, `title`, `rawText`, `language` (mặc định `"en"`).
  - `publishedAtUtc` (nullable nếu feed thiếu), `ingestedAtUtc`, `availableAtUtc` (`max(published, ingested)` ở Phase 1), `status` (`active` | `updated` | `removed`).
  - Unique: `@@unique([sourceId, externalId])`.
  - Hỗ trợ lưu lịch sử sửa đổi nếu bài đổi nội dung (bảng `RawItemRevision` tối giản).
- **`FearGreedSnapshot`:**
  - `id`, `sourceCode` (`"coingecko_global"` hoặc `"alternative_me"`), `value` (`Int`), `classification` (`String?`), `observedAtUtc`, `ingestedAtUtc`.
  - Unique: `@@unique([sourceCode, observedAtUtc])` — tách riêng từng nguồn, cấm trộn chung.
- **`CollectorRun`:**
  - Ghi log từng lần chạy job (`sourceId`, `startedAtUtc`, `finishedAtUtc`, `status`, `fetchedCount`, `insertedCount`, `errorMessage`) để giám sát ổn định 14 ngày.

---

## 4. Các điểm Codex phải xác minh trực tiếp trong `refs/freqtrade/` trước khi code

1. Tên file SQLite dry-run mặc định (xác nhận `tradesv3.dryrun.sqlite` vs `tradesv3.sqlite`) và cấu hình `db_url` khi sau này cần tách bot.
2. Vị trí chính xác của config `reduce_df_footprint` (cấp ngoài cùng hay trong `freqai`) — ghi chú lại cho backlog.
3. Chữ ký hàm `IStrategy` v3 (`INTERFACE_VERSION = 3`) cho Spot long-only: `populate_indicators`, `populate_entry_trend`, `populate_exit_trend`, `@informative`, và lưu ý tham số instance (`self.<param>.value`) của bản `2026.11`.
4. Cú pháp CLI `download-data`, `backtesting`, `lookahead-analysis`, `recursive-analysis` trong tag đang clone.
5. Hành vi `filter_features` trong `data_kitchen.py` xử lý `NaN` ở FreqAI ra sao — chỉ đọc và ghi chú 3 dòng vào `docs/BACKLOG_RESEARCH.md`.

---

## 5. Thứ tự triển khai & Tiêu chí hoàn thành (Go / No-Go Gate)

### Thứ tự làm

1. Dựng `engine/docker-compose.yml` + `config.example.json` (`dry_run: true`, bind UI `127.0.0.1:8080`, tắt các key nhạy cảm).
2. Tải dữ liệu OHLCV Spot (`BTC/USDT`, `ETH/USDT`, `1h` và `4h`, từ `2023-01-01`).
3. Viết `StrategyV0Baseline.py` (long-only, stoploss tĩnh, comment tiếng Việt).
4. Chạy `backtesting`, `lookahead-analysis`, và `recursive-analysis`; kiểm tra thủ công các nhánh chưa kích hoạt.
5. Triển khai dry-run lên Linux VPS (theo dõi qua SSH tunnel) — ghi log git SHA + hash config cho mỗi lần chạy.
6. Dựng `collector/` tối thiểu + Prisma migration + kiểm thử chạy lặp lại job (idempotent) + cron thu thập RSS EN & Fear & Greed.

### Tiêu chí qua cổng Phase 1 (trước khi mở bất kỳ mục nào trong Backlog)

- **Vận hành (14 ngày liên tục trên VPS):** Không crash lặp, `collector/` chạy idempotent không lỗi âm thầm, **từ 95% trở lên** tín hiệu dry-run khớp với backtest trên cùng cửa sổ thời gian (phải đối chiếu được vì sao lệch nếu có).
- **Chiến lược (tập Out-of-Sample):** Từ `200` lệnh trở lên (lưu ý: `200` lệnh đủ để lọc sơ bộ; nếu cần kiểm định thống kê kỳ vọng dương 1 chiến lược ở `delta = 0.1R`, `sigma = 1.2R`, alpha 1 phía 5%, power 80% thì cần cỡ ~890 lệnh, và so A/B 2 nhánh độc lập cần gần gấp đôi mỗi nhánh), Expectancy sau phí dương kể cả cận dưới bootstrap, Max Drawdown không vượt quá `20%`.
- **Kiểm tra code:** `npx tsc --noEmit`, `npx prisma validate`, `lookahead-analysis` và `recursive-analysis` đều pass.
- **Lưu ý trước tiền thật (chỉ khi vượt rất xa Phase 1):** Không nạp tiền thật trước khi tự rà soát văn bản pháp lý hiện hành tại Việt Nam về giao dịch tài sản số và sàn được cấp phép.

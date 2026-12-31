# AGENTS.md — Quy tắc làm việc cho AI Coding Agent (crypto-bot-lab)

## 1. Phạm vi hiện tại

- Chỉ triển khai **Phase 0–1** theo `docs/PHASE1_SPEC.md`.
- **KHÔNG** triển khai bất kỳ hạng mục nào trong `docs/BACKLOG_RESEARCH.md` (FreqAI, Triple-Barrier, Feature Bridge, CN news/slang, P2P/OTC, Telegram, X/Playwright, LLM, Short/Futures, Partial TP, ATR dynamic stop) trừ khi user yêu cầu mở rõ ràng.
- **KHÔNG** fork hay sửa file bên trong `refs/freqtrade/`. Thư mục `refs/` chỉ dùng để tra cứu source thật.

## 2. Nguyên tắc code (tối giản & kiểm chứng)

- Nêu rõ giả định và danh sách file định tạo/sửa **trước khi code** nếu chưa được duyệt.
- Giải pháp tối giản nhất đáp ứng spec; không thêm abstraction, queue, Redis, microservices hay 6 file skill thừa.
- Sửa đúng phạm vi yêu cầu, không refactor lan sang file không liên quan.
- Kết thúc mỗi tác vụ bằng **lệnh kiểm chứng thật** (`tsc`, `prisma validate`, `backtesting`, `lookahead-analysis`, `recursive-analysis`...) và báo kết quả trung thực (không bịa test pass).
- Ngôn ngữ: User mạnh JS/TS/Node/PostgreSQL/Prisma, mới học Python/pandas và tài chính. Mọi file Python bắt buộc có type hint, docstring ngắn, và **comment tiếng Việt** giải thích từng bước biến đổi DataFrame / logic tài chính.

## 3. Ràng buộc kỹ thuật Freqtrade & Anti-Bias

- Luôn kiểm tra chữ ký hàm, tên config và hành vi thật trực tiếp trong `refs/freqtrade/` (baseline `2026.11`, Python `3.12+`, `pandas` `3.0+`) trước khi viết code Python. Không đoán theo trí nhớ.
- Cột `date` của Freqtrade là **giờ mở nến (UTC)**. Nếu ghi tài liệu hay viết code ghép dữ liệu sau này, luôn phân biệt rõ `candle_open_utc` và `candle_close_utc`.
- Cấm `.shift(-1)`, `.iloc` nhìn trước tương lai, chuẩn hóa toàn cục trên DataFrame, hoặc vòng `for` duyệt từng dòng nến khi có thể vector hóa bằng `pandas`.
- Luôn giữ `dry_run: true` trong mọi config template.
- Không expose port `8080` của FreqUI thẳng ra Internet (chỉ bind `127.0.0.1` trong template để đi qua SSH tunnel/VPN).
- Không dùng `SampleStrategy` nguyên xi làm chiến lược đánh giá — chỉ tham khảo cấu trúc API từ đó.

## 4. Ràng buộc nguồn dữ liệu & Bảo mật

- Ngân sách dữ liệu **$0**. Cấm đề xuất hoặc tích hợp các API free đã ngừng trong năm 2026 (X Free API, Nitter, RSS.app X, Reddit public API/RSS/`.json`, CryptoPanic Free Developer API, CoinDesk Data Free API).
- Không nối Telegram vào luồng AI/ML (giữ ngoài Phase 1; nếu mở lại sau phải tự kiểm tra điều khoản chính thức tại thời điểm đó).
- Không viết code đặt lệnh P2P/OTC fiat hoặc dùng API key có quyền giao dịch thật / rút tiền.
- Không commit `.env`, `config.json`, `tradesv3*.sqlite*`, token hoặc key.
- Mọi timestamp lưu trong PostgreSQL bắt buộc ở chuẩn **UTC**, ingestion job phải **idempotent** (chạy lại không sinh bản ghi trùng).

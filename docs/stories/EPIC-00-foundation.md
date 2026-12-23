# EPIC-00 · Nền tảng kỹ thuật & DevOps

**Mục tiêu:** nền móng để mọi Epic chạy được: repo, CI, DB có transaction, cấu hình kinh tế chỉnh được, giám sát, và **rào chắn "không AI"**.
**Ưu tiên:** P0 · **Phase:** 1 (một phần 2–4) · **Tham chiếu:** `02-technical-spec.md` §1, §7, §10, §11, DEC-17

---

---

---

---

---

---

---

---

### US-0.1 · Khởi tạo monorepo Next.js + TypeScript + Tailwind
> P0 | 3 | Phase 1 | deps: — | trace: FR-14, §1

**Là** Dev, **tôi muốn** một monorepo pnpm (`apps/web`, `packages/*`, `scripts/seeding`) có lint/format/typecheck, **để** cả đội code theo cùng một cấu trúc.

**Tiêu chí nghiệm thu**
1. Given repo mới clone, When chạy `pnpm i && pnpm dev`, Then `apps/web` lên được và hiển thị trang chủ rỗng.
2. `pnpm lint`, `pnpm typecheck`, `pnpm test` chạy được ở gốc, đều xanh.
3. Biến môi trường được đọc qua một module zod; thiếu biến bắt buộc → app báo lỗi rõ khi khởi động.
4. `CLAUDE.md` ở gốc chứa: cấu trúc repo, quy ước, link tới `docs/` và bộ class 3D (v2 §4.4).

---

### US-0.2 · MongoDB Atlas + môi trường dev có transaction
> P0 | 3 | Phase 1 | deps: US-0.1 | trace: NFR-03, G-24

**Là** Dev, **tôi muốn** MongoDB hỗ trợ multi-document transaction ở cả local và cloud, **để** code ví tiền không phải đổi khi lên production.

**Tiêu chí nghiệm thu**
1. `docker compose up` khởi chạy Mongo **replica set** một node cho local.
2. Có helper `withTransaction(fn)` có retry cho lỗi `TransientTransactionError`; có test chứng minh rollback khi `fn` ném lỗi.
3. Script `db:init` tạo toàn bộ collection + index + TTL theo `02-technical-spec.md` §2 (chạy lại không lỗi).
4. Atlas staging/production tách biệt; chuỗi kết nối nằm trong secret manager, không trong repo.

---

### US-0.3 · CI/CD và môi trường staging/production
> P0 | 3 | Phase 1 | deps: US-0.1 | trace: §10, §11, G-26

**Là** Dev, **tôi muốn** mỗi PR tự chạy kiểm tra và có bản preview, **để** không merge code hỏng.

**Tiêu chí nghiệm thu**
1. Given mở PR, Then CI chạy lint + typecheck + unit + build + integration (Mongo replica set service); fail thì chặn merge.
2. Nhánh `main` tự deploy lên **staging**; production deploy bằng thao tác thủ công có phê duyệt.
3. Staging dùng cluster Atlas riêng và dữ liệu thử (không dùng dữ liệu người dùng thật).
4. Có tài liệu rollback (quay về bản trước trong ≤ 10 phút).

---

### US-0.4 · Khung package `game-engine` và `schemas`
> P0 | 2 | Phase 1 | deps: US-0.1 | trace: DEC-08, FR-04

**Là** Dev, **tôi muốn** hai package TS thuần được client và server cùng import, **để** logic trò chơi/chấm điểm chỉ viết một lần.

**Tiêu chí nghiệm thu**
1. `packages/game-engine` không phụ thuộc DOM/Node API (chạy được cả browser và Node) — có test chạy ở cả hai môi trường.
2. `packages/schemas` xuất zod schema + kiểu TS cho content, API và `app_config`.
3. Ngưỡng coverage của `game-engine` được đặt ở CI (≥ 95% dòng).

---

### US-0.5 · Quan sát: Sentry, log có cấu trúc, health check
> P1 | 3 | Phase 2 | deps: US-0.3 | trace: NFR-11

**Là** chủ sản phẩm, **tôi muốn** biết ngay khi có lỗi, **để** xử lý trước khi người dùng phàn nàn.

**Tiêu chí nghiệm thu**
1. Lỗi client và server lên Sentry kèm `release`, `request_id`, không kèm PII thô.
2. `GET /api/health` kiểm tra kết nối DB và trả phiên bản; có monitor uptime gọi định kỳ.
3. Cảnh báo (email/Telegram) cho: tỉ lệ 5xx tăng, job đối soát ví báo lệch (US-6.1), lỗi tặng vật phẩm lặp lại.

---

### US-0.6 · Nền tảng bảo mật: header/CSP, rate-limit, quản lý secret
> P0 | 3 | Phase 1 | deps: US-0.1 | trace: NFR-05, §7

**Là** Dev, **tôi muốn** các biện pháp bảo mật mặc định, **để** mọi endpoint mới được bảo vệ ngay từ đầu.

**Tiêu chí nghiệm thu**
1. Có middleware rate-limit cấu hình theo route (key = IP / user / email) và trả `429 RATE_LIMITED`.
2. Header: CSP (cho phép YouTube + R2), HSTS, `X-Content-Type-Options`, `Referrer-Policy`; có test snapshot.
3. Kiểm tra `Origin` cho mọi request ghi (POST/PATCH/DELETE) dùng cookie.
4. Secrets chỉ đọc từ env; CI quét secret bị commit.

---

### US-0.7 · `app_config` và feature flag
> P0 | 3 | Phase 1 | deps: US-0.2, US-0.4 | trace: DEC-05

**Là** chủ sản phẩm, **tôi muốn** chỉnh số liệu kinh tế/level và bật-tắt tính năng không cần deploy, **để** tinh chỉnh sau beta.

**Tiêu chí nghiệm thu**
1. Giá trị mặc định ở PRD §5–6 được seed vào `app_config` (`economy`, `levels`, `level_rewards`, `zones`, `flags`) và validate bằng zod khi đọc.
2. Server cache config ≤ 60 giây; đổi config có hiệu lực không cần restart.
3. Mọi hằng số kinh tế/level trong code lấy từ config (không magic number) — có test lint/grep.
4. Có cờ `shop_enabled`, `arena_enabled`, `leaderboard_enabled`, `payments_enabled` (3 cờ sau **mặc định tắt**, tính năng làm sau); cờ tắt → API trả `FEATURE_DISABLED`, UI ẩn mục tương ứng.
5. Validator chéo: mọi `sku` trong `level_rewards`, `starter_item` phải tồn tại trong `shop_items`; mọi `zone` trong `zones` phải có ≥ 1 bài đã publish (cảnh báo).

---

### US-0.8 · Sao lưu & diễn tập khôi phục
> P0 | 2 | Phase 4 | deps: US-0.2 | trace: NFR-08

**Là** chủ sản phẩm, **tôi muốn** biết dữ liệu có thể khôi phục, **để** không mất sổ cái tiền khi có sự cố.

**Tiêu chí nghiệm thu**
1. Cluster production có backup tự động (RPO ≤ 24h).
2. Runbook khôi phục và **đã diễn tập một lần** vào staging, ghi lại thời gian thực tế (RTO ≤ 4h).

---

### US-0.9 · [Làm sau] Scheduler ngoài gọi endpoint cron
> P2 | 3 | Later | deps: US-0.3 | trace: DEC-11, G-12

**Là** Dev, **tôi muốn** một scheduler ngoài app gọi endpoint cron khi cần (kiểm tra video chết, nhắc học, đối soát thanh toán sau này), **để** các job chạy đúng hạn bất kể gói hosting. *Hiện chưa cần: không có job định kỳ nào trong phạm vi hiện tại.*

**Tiêu chí nghiệm thu**
1. Scheduler (Cloudflare Cron / GitHub Actions / Vercel Pro — chốt ở OQ-05) gọi `/api/cron/*` với Secret Header theo lịch: reminders 15’, payment-reconcile 10’, video-health hằng ngày, league-rollover thứ Hai 00:05 ICT.
2. Gọi thiếu/sai Secret → `401`; mọi endpoint cron idempotent (gọi hai lần liên tiếp không tạo hiệu ứng kép).
3. Có log mỗi lần chạy + cảnh báo khi bỏ lỡ.

---

### US-0.10 · Khung i18n tiếng Việt
> P1 | 2 | Phase 2 | deps: US-0.1 | trace: NFR-14

**Là** Dev, **tôi muốn** mọi chuỗi UI nằm trong file ngôn ngữ, **để** sau này thêm ngôn ngữ không phải sửa component.

**Tiêu chí nghiệm thu**
1. Có hàm `t(key)` + file `vi.json`; lint chặn chuỗi tiếng Việt hard-code trong JSX.
2. Nhãn `WORK/LIFE` ("Công việc"/"Đời sống") lấy từ i18n.

---

### US-0.11 · Rào chắn "không dùng AI"
> P0 | 2 | Phase 1 | deps: US-0.3 | trace: DEC-17, NFR-02

**Là** chủ sản phẩm, **tôi muốn** CI ngăn mọi lệch hướng sang dùng AI, **để** chi phí token luôn bằng 0 (cả lúc chạy lẫn lúc dựng nội dung).

**Tiêu chí nghiệm thu**
1. CI quét `package.json`/lockfile của mọi workspace với danh sách chặn (SDK của OpenAI, Anthropic, Google GenAI, Azure Speech, ElevenLabs, Replicate… cấu hình được); phát hiện → fail.
2. CI quét mã nguồn tìm hostname API AI đã biết; phát hiện → fail.
3. Schema biến môi trường (US-0.1) không chứa khóa AI; `CLAUDE.md` ghi rõ quy tắc.
4. Có test chứng minh CI thực sự fail khi thêm một dependency bị chặn vào nhánh thử.

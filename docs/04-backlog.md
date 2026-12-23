# 04 · Backlog tổng hợp

> **Sinh tự động** bởi `scripts/build-backlog.py` từ `docs/stories/*.md` — không sửa tay. Import `backlog.csv` vào Jira/Linear/Notion.

**110 story · 473 điểm · 441 tiêu chí nghiệm thu.**

## Tổng điểm theo Phase

| Phase | Số story | P0 | P1 | P2 | Tổng |
|---|---|---|---|---|---|
| Phase 1 | 25 | 104 | 0 | 0 | 104 |
| Phase 2 | 30 | 127 | 11 | 0 | 138 |
| Phase 3 | 23 | 44 | 63 | 0 | 107 |
| Phase 4 | 14 | 14 | 37 | 0 | 51 |
| Later | 18 | 0 | 53 | 20 | 73 |
| **Tổng** | 110 | 289 | 164 | 20 | 473 |

## Tổng điểm theo Epic

| Epic | Số story | P0 | P1 | P2 | Tổng |
|---|---|---|---|---|---|
| EPIC-00 · Nền tảng kỹ thuật & DevOps | 11 | 21 | 5 | 3 | 29 |
| EPIC-01 · Auth, Onboarding & Profile | 12 | 16 | 22 | 0 | 38 |
| EPIC-02 · Kho nội dung dựng sẵn (Content Build Pipeline — **không dùng AI**) | 12 | 53 | 3 | 0 | 56 |
| EPIC-03 · 3D Game UI, Bản đồ vùng học & Thẻ Thử Thách | 15 | 56 | 16 | 0 | 72 |
| EPIC-04 · Data-Driven Mini-Games | 9 | 41 | 0 | 8 | 49 |
| EPIC-05 · SRS, Streak & Nộp kết quả | 9 | 21 | 16 | 3 | 40 |
| EPIC-06 · Ví Xu, Cửa hàng, Kho đồ & Tặng vật phẩm | 15 | 29 | 35 | 3 | 67 |
| EPIC-07 · Level & Tiến trình vô hạn | 6 | 26 | 0 | 3 | 29 |
| EPIC-08 · Admin & Vận hành nội dung | 8 | 8 | 29 | 0 | 37 |
| EPIC-09 · Analytics & KPI | 4 | 5 | 12 | 0 | 17 |
| EPIC-10 · PWA, Pháp lý & Hardening | 9 | 13 | 26 | 0 | 39 |

## Danh sách theo Phase


### Phase 1

| ID | Epic | Tiêu đề | Ưu tiên | Điểm | Phụ thuộc |
|---|---|---|---|---|---|
| [US-0.1](stories/EPIC-00-foundation.md) | EPIC-00 | Khởi tạo monorepo Next.js + TypeScript + Tailwind | P0 | 3 | — |
| [US-0.2](stories/EPIC-00-foundation.md) | EPIC-00 | MongoDB Atlas + môi trường dev có transaction | P0 | 3 | US-0.1 |
| [US-0.3](stories/EPIC-00-foundation.md) | EPIC-00 | CI/CD và môi trường staging/production | P0 | 3 | US-0.1 |
| [US-0.4](stories/EPIC-00-foundation.md) | EPIC-00 | Khung package `game-engine` và `schemas` | P0 | 2 | US-0.1 |
| [US-0.6](stories/EPIC-00-foundation.md) | EPIC-00 | Nền tảng bảo mật: header/CSP, rate-limit, quản lý secret | P0 | 3 | US-0.1 |
| [US-0.7](stories/EPIC-00-foundation.md) | EPIC-00 | `app_config` và feature flag | P0 | 3 | US-0.2, US-0.4 |
| [US-0.11](stories/EPIC-00-foundation.md) | EPIC-00 | Rào chắn "không dùng AI" | P0 | 2 | US-0.3 |
| [US-1.1](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Đăng ký bằng Email/Mật khẩu | P0 | 3 | US-0.2, US-0.6, US-1.12 |
| [US-1.3](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Đăng nhập, phiên làm việc, đăng xuất | P0 | 5 | US-1.1 |
| [US-1.12](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Đồng ý Điều khoản & Chính sách quyền riêng tư khi đăng ký | P0 | 1 | — |
| [US-2.1](stories/EPIC-02-content-seeding.md) | EPIC-02 | Schema nội dung v3 và validator ngữ nghĩa | P0 | 5 | US-0.4 |
| [US-2.2](stories/EPIC-02-content-seeding.md) | EPIC-02 | Danh sách từ gốc, vùng (zone) và độ khó từ CSV | P0 | 3 | US-0.1 |
| [US-2.3](stories/EPIC-02-content-seeding.md) | EPIC-02 | Nhập dữ liệu từ nguồn mở (từ điển, câu ví dụ) | P0 | 8 | US-2.1, US-2.2, US-0.11 |
| [US-2.4](stories/EPIC-02-content-seeding.md) | EPIC-02 | Audio: lấy từ nguồn có giấy phép, dự phòng giọng đọc trình duyệt | P0 | 5 | US-2.3 |
| [US-2.6](stories/EPIC-02-content-seeding.md) | EPIC-02 | Gom thành bài 15 từ, ghi MongoDB, `word_bank`, nhiễu tính sẵn | P0 | 5 | US-2.1, US-2.11, US-0.2 |
| [US-2.7](stories/EPIC-02-content-seeding.md) | EPIC-02 | Kiểm tra tự động và báo cáo QA | P0 | 5 | US-2.1, US-2.4, US-2.6 |
| [US-2.10](stories/EPIC-02-content-seeding.md) | EPIC-02 | Publish / Unpublish theo bài | P0 | 2 | US-2.7 |
| [US-2.11](stories/EPIC-02-content-seeding.md) | EPIC-02 | Dựng câu hỏi bằng luật (rule-based, không AI) | P0 | 8 | US-2.3 |
| [US-3.1](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | Design tokens, font và CSS nền | P0 | 3 | US-0.1 |
| [US-3.5](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | Audio manager (nhạc nền, SFX, mở khóa autoplay) | P0 | 3 | US-0.1 |
| [US-4.1](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Engine lõi: PRNG có seed, kế hoạch câu hỏi, sinh nhiễu | P0 | 8 | US-0.4, US-2.1 |
| [US-5.1](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | Hàm SRS (ladder 1/3/7/14/30) | P0 | 5 | US-0.4 |
| [US-6.1](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | Lõi sổ cái Ví (Xu) | P0 | 8 | US-0.2 |
| [US-7.1](stories/EPIC-07-level-progression.md) | EPIC-07 | Đường cong Level & áp dụng XP (có trần level) | P0 | 5 | US-0.4, US-0.7 |
| [US-7.5](stories/EPIC-07-level-progression.md) | EPIC-07 | Trần Xu mỗi ngày & chống cày | P0 | 3 | US-0.7, US-6.1 |

### Phase 2

| ID | Epic | Tiêu đề | Ưu tiên | Điểm | Phụ thuộc |
|---|---|---|---|---|---|
| [US-0.5](stories/EPIC-00-foundation.md) | EPIC-00 | Quan sát: Sentry, log có cấu trúc, health check | P1 | 3 | US-0.3 |
| [US-0.10](stories/EPIC-00-foundation.md) | EPIC-00 | Khung i18n tiếng Việt | P1 | 2 | US-0.1 |
| [US-1.4](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Đăng nhập Google OAuth | P1 | 3 | US-1.3 |
| [US-1.6](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Onboarding & quà tân thủ | P0 | 5 | US-1.3, US-3.1, US-3.2, US-3.4, US-6.1, US-6.13, US-1.9 |
| [US-1.9](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Cập nhật mục tiêu, múi giờ, cài đặt | P0 | 2 | US-1.3 |
| [US-2.5](stories/EPIC-02-content-seeding.md) | EPIC-02 | Hình minh họa: emoji/icon/ảnh mở | P0 | 5 | US-2.3 |
| [US-2.8](stories/EPIC-02-content-seeding.md) | EPIC-02 | Mốc nội dung: 30 bài đầu (450 từ) đã duyệt | P0 | 5 | US-2.3, US-2.4, US-2.5, US-2.7, US-2.11 |
| [US-3.2](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `GameButton3D` | P0 | 3 | US-3.1, US-3.5 |
| [US-3.3](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `TopHudBar`, `CoinPill`, `FireProgressBar`, thanh Level/XP | P0 | 5 | US-3.1, US-3.4 |
| [US-3.4](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `MascotOwl` (Linh vật Cú) và biểu cảm | P0 | 5 | US-3.1 |
| [US-3.6](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | App shell: `BottomNav3D`, `DesktopSidebar`, layout | P0 | 3 | US-3.2, US-3.3 |
| [US-3.7](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | Màn hình Bản đồ Đảo Vùng học (Zone Map) | P0 | 8 | US-3.3, US-3.6, US-2.6, US-7.3 |
| [US-3.11](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `MediaCard` mặc định (ảnh + audio) và fallback video | P0 | 5 | US-3.1, US-3.2, US-3.5 |
| [US-3.12](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `QuickQuizGrid` — câu đố nghĩa tức thì | P0 | 5 | US-3.2, US-4.1 |
| [US-3.13](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `FloatingWordCard`, ví dụ và phát âm | P1 | 3 | US-3.11, US-3.5 |
| [US-3.14](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | Bộ điều khiển luồng chặng (state machine) và khôi phục tiến độ | P0 | 8 | US-3.11, US-3.12, US-4.8, US-7.3 |
| [US-3.15](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | Màn hình Tổng kết bài & Mở Rương Kho Báu | P0 | 5 | US-3.14, US-3.4, US-6.1, US-7.4 |
| [US-3.16](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | Trạng thái loading / lỗi / rỗng / offline cho màn hình lõi | P0 | 3 | US-3.1 |
| [US-4.7](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Đường ống câu sai → hàng đợi SRS | P0 | 3 | US-4.8, US-5.1 |
| [US-4.8](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Chấm lại ở server: `submit-stage` | P0 | 5 | US-4.1, US-5.4 |
| [US-5.3](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | Streak theo múi giờ + Khiên tự dùng + mốc thưởng | P0 | 5 | US-0.4, US-0.7 |
| [US-5.4](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | Nộp chặng/hoàn thành bài trong một transaction (điểm, Xu, level, quà) | P0 | 8 | US-0.2, US-5.1, US-5.3, US-6.1, US-7.1, US-7.2, US-7.5 |
| [US-6.13](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | Dịch vụ kho đồ & tặng vật phẩm | P0 | 5 | US-0.2, US-6.1 |
| [US-6.14](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | Danh mục vật phẩm ban đầu & quy tắc định giá | P0 | 3 | US-0.2, US-0.7 |
| [US-7.2](stories/EPIC-07-level-progression.md) | EPIC-07 | Thưởng lên level & tặng vật phẩm | P0 | 5 | US-7.1, US-6.1, US-6.13 |
| [US-7.3](stories/EPIC-07-level-progression.md) | EPIC-07 | Vùng học (zone) mở khóa theo level & bộ chọn bài ngẫu nhiên | P0 | 8 | US-7.1, US-2.6 |
| [US-7.4](stories/EPIC-07-level-progression.md) | EPIC-07 | Giao diện Level/XP: thanh XP, modal lên level, trạng thái MAX | P0 | 5 | US-3.3, US-7.2 |
| [US-8.1](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Phân quyền Admin & nhật ký thao tác | P0 | 3 | US-1.3 |
| [US-8.2](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Danh sách bài học, QA checklist, publish | P0 | 5 | US-8.1, US-2.7 |
| [US-9.1](stories/EPIC-09-analytics-kpi.md) | EPIC-09 | Thu thập sự kiện (client + server) | P0 | 5 | US-1.3, US-0.6 |

### Phase 3

| ID | Epic | Tiêu đề | Ưu tiên | Điểm | Phụ thuộc |
|---|---|---|---|---|---|
| [US-1.5](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Quên & đặt lại mật khẩu | P1 | 3 | US-1.1, US-5.7 |
| [US-1.8](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Màn hình Hồ sơ | P1 | 5 | US-1.9, US-3.3, US-3.4, US-7.1 |
| [US-1.11](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Chống lạm dụng đăng ký | P1 | 3 | US-1.1 |
| [US-3.9](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `ChallengeFrame` và `YouTubeClipPlayer` | P1 | 8 | US-3.1, US-3.2, US-3.5, US-3.11 |
| [US-3.10](stories/EPIC-03-game-ui-roadmap-challenge.md) | EPIC-03 | `InteractiveSubtitle` (phụ đề song ngữ tương tác) | P1 | 5 | US-3.9 |
| [US-4.2](stories/EPIC-04-minigames-arena.md) | EPIC-04 | `GameShell`, `FeedbackPopup`, combo, kết quả vòng | P0 | 5 | US-4.1, US-3.2, US-3.3, US-3.4 |
| [US-4.3](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Phản xạ 5 giây — kiểu Part 2 (`Part2BombReflex`) | P0 | 5 | US-4.2 |
| [US-4.4](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Giải mã hồ sơ — Điền từ vào câu (kiểu Part 5) (`Part5EmailGame`) | P0 | 5 | US-4.2 |
| [US-4.5](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Lắp ráp phản xạ — Ghép câu (`SentenceBlocks`) | P0 | 5 | US-4.2 |
| [US-4.6](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Thám tử hiện trường — Nghe & chọn hình (`Part1ImageGame`) | P0 | 5 | US-4.2, US-2.5 |
| [US-5.2](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | Trộn từ ôn vào bài | P0 | 3 | US-5.1, US-7.3 |
| [US-5.7](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | Bộ gửi Email (Push để sau) | P1 | 3 | US-0.6 |
| [US-5.10](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | Trải nghiệm Streak: dùng Khiên, đứt chuỗi, sắp đứt | P1 | 3 | US-5.3, US-3.3 |
| [US-6.7](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | Cửa hàng: giao diện, định giá và API mua | P0 | 8 | US-6.1, US-6.13, US-6.14, US-3.6 |
| [US-6.8](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | Kho đồ: xem, trang bị, hiển thị trên Cú/Avatar | P0 | 5 | US-6.7, US-3.4 |
| [US-8.3](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Chỉnh sửa nội dung từ vựng | P1 | 5 | US-8.2, US-2.1 |
| [US-8.4](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Clip Studio: chọn clip, cắt đoạn, nhập phụ đề thật | P1 | 8 | US-8.1, US-2.1 |
| [US-8.6](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Xử lý báo lỗi nội dung từ người dùng | P1 | 3 | US-8.1, US-3.11 |
| [US-9.2](stories/EPIC-09-analytics-kpi.md) | EPIC-09 | Job tổng hợp KPI | P1 | 5 | US-9.1 |
| [US-9.3](stories/EPIC-09-analytics-kpi.md) | EPIC-09 | Dashboard KPI cho Admin | P1 | 5 | US-9.2, US-8.1 |
| [US-9.4](stories/EPIC-09-analytics-kpi.md) | EPIC-09 | Thu thập phản hồi trong ứng dụng (beta) | P1 | 2 | US-9.1 |
| [US-10.1](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | PWA: manifest, service worker, cài đặt, cache bài đang chơi | P1 | 5 | US-3.6 |
| [US-10.8](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Vận hành Beta kín (50–100 người) | P0 | 3 | US-9.1 |

### Phase 4

| ID | Epic | Tiêu đề | Ưu tiên | Điểm | Phụ thuộc |
|---|---|---|---|---|---|
| [US-0.8](stories/EPIC-00-foundation.md) | EPIC-00 | Sao lưu & diễn tập khôi phục | P0 | 2 | US-0.2 |
| [US-1.10](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | Xuất dữ liệu & xóa tài khoản | P1 | 3 | US-1.3, US-6.1 |
| [US-2.9](stories/EPIC-02-content-seeding.md) | EPIC-02 | Mở rộng kho bài theo lô | P1 | 3 | US-2.8 |
| [US-2.12](stories/EPIC-02-content-seeding.md) | EPIC-02 | Sổ giấy phép & trang ghi công nguồn dữ liệu | P0 | 2 | US-2.7 |
| [US-6.9](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | Mua & dùng Khiên Streak (bằng Xu) | P1 | 2 | US-6.7, US-5.3 |
| [US-8.7](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Quản trị danh mục cửa hàng | P1 | 3 | US-8.1 |
| [US-8.8](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | Tra cứu ví & điều chỉnh Xu/vật phẩm thủ công | P1 | 5 | US-8.1, US-6.1, US-6.13 |
| [US-10.2](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Rà soát trợ năng | P1 | 5 | US-3.14, US-4.2 |
| [US-10.3](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Ngân sách hiệu năng & test thiết bị tầm thấp | P1 | 5 | US-3.14 |
| [US-10.4](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Trang pháp lý & chính sách | P0 | 3 | US-1.12, US-2.12 |
| [US-10.5](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Rà soát bảo mật | P0 | 5 | US-6.7, US-1.3 |
| [US-10.6](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Bộ test E2E (Playwright) | P1 | 8 | US-3.14, US-6.8 |
| [US-10.7](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Kiểm thử tải | P1 | 3 | US-4.8, US-6.7 |
| [US-10.9](stories/EPIC-10-pwa-compliance-hardening.md) | EPIC-10 | Checklist launch & kế hoạch rollback | P0 | 2 | US-10.4, US-10.5, US-0.8, US-2.12 |

### Later

| ID | Epic | Tiêu đề | Ưu tiên | Điểm | Phụ thuộc |
|---|---|---|---|---|---|
| [US-0.9](stories/EPIC-00-foundation.md) | EPIC-00 | [Làm sau] Scheduler ngoài gọi endpoint cron | P2 | 3 | US-0.3 |
| [US-1.2](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | [Làm sau] Xác minh email | P1 | 2 | US-1.1, US-5.7 |
| [US-1.7](stories/EPIC-01-auth-onboarding-profile.md) | EPIC-01 | [Làm sau] Quản lý đăng ký Web Push | P1 | 3 | US-1.3, US-0.6 |
| [US-4.9](stories/EPIC-04-minigames-arena.md) | EPIC-04 | Đấu trường TOEIC (Arena) | P2 | 8 | US-4.1, US-4.2 |
| [US-5.6](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | [Làm sau] Cron gửi nhắc học (claim-trước-khi-gửi) | P1 | 8 | US-0.9, US-5.7, US-1.7 |
| [US-5.8](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | [Làm sau] Mẫu thông điệp nhập vai | P1 | 2 | US-5.6 |
| [US-5.9](stories/EPIC-05-srs-streak-reminder.md) | EPIC-05 | [Làm sau] Chế độ "Ôn nhanh" sau khi xong bài ngày | P2 | 3 | US-5.2, US-4.2 |
| [US-6.0](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Đăng ký tài khoản merchant cổng thanh toán | P1 | 1 | — |
| [US-6.2](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Danh mục SKU Kim cương & Pro | P1 | 2 | US-0.7 |
| [US-6.3](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Tạo đơn VietQR + lớp `PaymentProvider` | P1 | 5 | US-6.0, US-6.1, US-6.2 |
| [US-6.4](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Webhook thanh toán (chữ ký, idempotent, ACID) | P1 | 8 | US-6.3 |
| [US-6.5](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Popup VietQR (UI) và trạng thái thời gian thực | P1 | 5 | US-6.3, US-3.2 |
| [US-6.6](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Job đối soát đơn thanh toán | P1 | 5 | US-6.4, US-0.9 |
| [US-6.10](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Kích hoạt, gia hạn và hết hạn gói Pro | P1 | 5 | US-6.4 |
| [US-6.11](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Lịch sử nạp & biên nhận | P1 | 2 | US-6.4, US-1.8 |
| [US-6.12](stories/EPIC-06-wallet-shop-payment.md) | EPIC-06 | [Làm sau] Cảnh báo bất thường giao dịch | P2 | 3 | US-6.4, US-0.5 |
| [US-7.6](stories/EPIC-07-level-progression.md) | EPIC-07 | Bảng xếp hạng toàn thời gian *(tùy chọn)* | P2 | 3 | US-7.1 |
| [US-8.5](stories/EPIC-08-admin-content-ops.md) | EPIC-08 | [Làm sau] Job kiểm tra sức khỏe video định kỳ | P1 | 5 | US-8.4, US-0.9 |

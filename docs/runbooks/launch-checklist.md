# Checklist launch (US-10.9 #1)

Chỉ launch khi **mọi** mục dưới đây được đánh dấu kèm người xác nhận + ngày. Mục nào "chưa làm được trong môi trường dựng dự án" được ghi rõ để không bị bỏ sót.

## A. Phải tự động/đo được (chạy lệnh, dán kết quả vào biên bản launch)
| # | Mục | Lệnh / cách kiểm | Kỳ vọng |
|---|---|---|---|
| A1 | Rào chắn không-AI + quét secret | `node scripts/guard/no-ai.mjs && node scripts/guard/secrets.mjs` | "không có …" / "không phát hiện secret" |
| A2 | Typecheck + test | `pnpm typecheck && pnpm test` | xanh |
| A3 | Build production | `pnpm build` | thành công |
| A4 | E2E HTTP + bảo mật + trình duyệt | `e2e-smoke.ts`, `security-smoke.ts`, `pnpm --filter web exec playwright test` (xem README) | tất cả đạt |
| A5 | Đối soát ví = sổ cái | `pnpm --filter web db:reconcile` | **0 lệch** |
| A6 | Backup + diễn tập khôi phục | `scripts/ops/backup.sh && scripts/ops/restore-drill.sh` | khớp số lượng, 0 lệch ví; ghi lại thời gian khôi phục (RTO) |
| A7 | Lỗ hổng phụ thuộc | `pnpm audit --prod` | không High/Critical (hoặc có ghi chấp nhận rủi ro trong `docs/security-review.md`) |
| A8 | Tải | `loadtest.ts` (xem `load/README.md`) trên **hạ tầng giống production** | p95 < 200 ms, lỗi < 0,5%, không sở hữu kép/ví âm |
| A9 | Lighthouse CI | `lhci autorun` (xem `docs/performance.md`) | đạt ngưỡng |

## B. Cấu hình production
- [ ] `JWT_SECRET` ≥ 32 ký tự ngẫu nhiên, **khác** mọi môi trường khác; `APP_ORIGIN` đúng domain HTTPS.
- [ ] `pnpm --filter web ops show` ⇒ `flags.payments_enabled=false`, `arena_enabled=false`, `leaderboard_enabled=false` (trừ khi chủ sản phẩm chủ động bật), `shop_enabled=true`.
- [ ] `ALERT_WEBHOOK_URL` đã đặt và **đã thử bắn một cảnh báo thật** (ví dụ chạy `db:reconcile` trên DB có lệch giả lập ở staging) — chưa kiểm chứng được trong môi trường dựng dự án.
- [ ] `SENTRY_DSN` đã đặt, gây một lỗi thử và thấy nó trong Sentry — chưa kiểm chứng được.
- [ ] `RESEND_API_KEY` + `EMAIL_FROM` đã đặt; gửi thử email quên mật khẩu tới hộp thư thật — chưa kiểm chứng được. (Thiếu khóa ⇒ chỉ log, **không gửi**.)
- [ ] Tuỳ chọn: `TURNSTILE_SECRET` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (chống đăng ký hàng loạt). Nếu đặt, kiểm form đăng ký trên trình duyệt thật.
- [ ] Rate-limit hiện **trong bộ nhớ từng instance**: chỉ chạy **1 instance** hoặc chuyển sang kho chung (Redis/Mongo) trước khi scale ngang.
- [ ] HTTPS bắt buộc (cookie `secure`); kiểm header CSP/HSTS ở domain thật.
- [ ] Bản sao lưu tự động theo lịch (cron `scripts/ops/backup.sh`, giữ ≥ 14 bản, **sao ra ngoài máy chủ**).

## C. Nội dung & pháp lý
- [ ] Kho nội dung thật **≥ 60 bài đã duyệt** (`pnpm --filter web content list`), không còn bài `DEV-FIXTURE` được publish (code đã chặn ở production — kiểm tra bằng `content licenses`).
- [ ] Mỗi mẩu có `license` + `attribution`; trang `/sources` khớp (`pnpm --filter web content licenses`; sinh lại `docs/content-sources.md` sau mỗi lần dựng kho).
- [ ] Nghĩa tiếng Việt **không** dùng AI/dịch máy (nguồn đã chốt, ghi trong `docs/content-sources.md`).
- [ ] Văn bản pháp lý (`apps/web/src/content/legal.ts`) **đã được chủ sản phẩm duyệt và có tư vấn pháp lý** (Nghị định 13/2023/NĐ-CP). Đây là bản nháp kỹ thuật — xem `docs/legal-review.md`. Đặt `NEXT_PUBLIC_CONTACT_EMAIL` **trước khi build** (biến build-time; mặc định là `support@lucy.example` — địa chỉ giả) rồi build lại.
- [ ] Đổi `terms_version` nếu sửa điều khoản ⇒ người dùng được hỏi đồng ý lại.

## D. Tài khoản & vận hành
- [ ] Tài khoản admin cuối cùng: `pnpm --filter web make-admin <email>`; xóa/thu hồi mọi admin thử nghiệm (`make-admin <email> --revoke`). Admin chỉ cấp qua CLI.
- [ ] Mật khẩu admin mạnh; (khuyến nghị) bật 2FA ở nhà cung cấp email.
- [ ] Đã đọc `rollback.md` và `incidents.md`; người trực biết lệnh `ops flag …`.
- [ ] Đã diễn tập **rollback bằng cờ** trên staging (tắt rồi bật `shop_enabled`, thấy trong ≤ 60 giây).
- [ ] Trang `/status` hoặc kênh thông báo cho người dùng đã sẵn (xem mục "Thông báo" trong `rollback.md`).

## E. Kết thúc beta (nếu có) → xem `beta-ops.md` mục "Biên bản kết thúc"

---
## Việc còn lại đã biết khi viết checklist này (cần chủ + ngày)
- Banner thông báo sự cố trong app **chưa có** (rollback.md nhắc tới) — hiện chỉ thông báo qua kênh ngoài.
- Tự động phát hiện thiết bị yếu để giảm hiệu ứng **chưa có** (chỉ có công tắc thủ công).
- Lighthouse mobile/4G + ngưỡng JS ban đầu 250 KB gzip chưa cấu hình (xem `docs/performance.md`).
- Giới hạn tốc độ trong bộ nhớ ⇒ chạy 1 instance (SEC-5).
- Dự án chưa là git repo: cần `git init`, commit đầu, bật Dependabot, quét secret lịch sử.

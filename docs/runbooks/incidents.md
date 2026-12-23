# Runbook sự cố (US-10.9 #3)

Nguyên tắc chung: **giữ an toàn tiền/vật phẩm trước, sửa nguyên nhân sau.** Mọi điều chỉnh Xu/vật phẩm đi qua `ADMIN_ADJUST`/`adminGrantItem` (có lý do, sổ cái, audit) — **không** sửa tay trong Mongo.

## 1. Clip/media chết hàng loạt
Triệu chứng: nhiều sự kiện `video_fallback_shown` (reason `BLOCKED`/`ERROR`/`TIMEOUT`) trong analytics; phản hồi "video không phát".
- Người dùng **không bị chặn**: UI tự rơi về thẻ ảnh + audio ≤ 2 giây (đã có test E2E).
- Xử lý: `/admin/lessons` → bài/từ → gỡ clip (`setClip null`) hoặc thay `youtube_id`. Gỡ hàng loạt bằng admin; mọi thay đổi vào audit.
- Nếu do chính sách YouTube (mã 150/152/153 nhúng bị cấm): gỡ clip đó khỏi nội dung, ghi vào `docs/content-sources.md`.
- Kiểm tra sau: mở thử 3 từ có clip ở mobile + desktop.

## 2. Ví lệch sổ cái
Triệu chứng: `db:reconcile` báo lệch (và gửi `ALERT_WEBHOOK_URL`).
1. `pnpm --filter web ops access registration_open false` (không bắt buộc) và **không** chạy bù thủ công ngay.
2. `pnpm --filter web db:reconcile` — ghi lại user/chênh lệch.
3. Với mỗi user lệch: xem `wallet_transactions` của user (sổ cái là nguồn sự thật — spec §2.3). Tìm giao dịch thiếu/trùng `idempotency_key`.
4. Sửa **bằng giao dịch bù** (`ADMIN_ADJUST` ±, lý do ghi mã sự cố) rồi chạy lại `db:reconcile` đến khi 0 lệch.
5. Tìm nguyên nhân gốc (đường ghi nào đã cập nhật `wallet.coins` ngoài `wallet.ts`? Test chặn `$inc` thẳng đã tồn tại); thêm test tái hiện trước khi sửa.

## 3. Lỗi tặng/mất vật phẩm (kho đồ sai)
- Người dùng mất món đã mua: kiểm `inventory_transactions` + `wallet_transactions` (khóa `SHOP:…`). Nếu đã trừ Xu mà không có món ⇒ `adminGrantItem` (admin → Người dùng → Tặng vật phẩm) với lý do.
- Người dùng có món nhân đôi/quá số lượng: `adminRevokeItem` (có lý do) — **không** xóa document tay.
- Khiên Streak: tối đa `shield_max`; mua vượt ⇒ `INVENTORY_FULL` (Xu không bị trừ). Nếu thấy trừ Xu mà không tăng khiên ⇒ coi như lỗi 3 ở trên (cả hai nằm cùng một transaction nên không nên xảy ra — báo ngay).
- Tạm dừng nguồn lỗi: `ops flag shop_enabled false`.

## 4. Lỗi cấu hình `app_config`
Triệu chứng: server ném `app_config không hợp lệ: …` ⇒ mọi API đọc config trả 500.
1. Xem log (có `requestId`) để biết trường sai.
2. Khôi phục giá trị đúng: `ops show` có thể không chạy được nếu config hỏng ⇒ dùng `mongosh` sửa document `app_config` tương ứng (`_id` = `economy|levels|level_rewards|zones|flags|access`) theo mặc định ở `packages/schemas/src/config.ts`; hoặc chạy `pnpm db:seed` **chỉ trên staging** (seed ghi đè config mặc định — KHÔNG chạy trên production nếu đã tinh chỉnh kinh tế).
3. Chờ ≤ 60 giây (TTL) hoặc restart instance. Kiểm `/api/health` và `/api/me`.
4. Phòng ngừa: luôn đổi cờ bằng `ops …` (validate bằng zod trước khi ghi); đổi kinh tế phải có test `validateConfigAgainstCatalog`.

## 5. Spam/lạm dụng đăng ký hoặc tấn công đăng nhập
- `ops access registration_open false` hoặc `invite_required true`.
- Nhớ: rate-limit đang trong bộ nhớ (reset khi restart; không chia sẻ giữa instance). Bật Turnstile nếu cần.
- Phiên nghi ngờ: người dùng dùng "Đăng xuất mọi thiết bị"; reuse refresh token tự thu hồi cả họ phiên.

## 6. Lộ secret
Xoay `JWT_SECRET` (đăng xuất toàn bộ người dùng — chấp nhận), `RESEND_API_KEY`, `SENTRY_DSN`, `ALERT_WEBHOOK_URL`, mật khẩu Mongo. Chạy lại `node scripts/guard/secrets.mjs`. Ghi postmortem.

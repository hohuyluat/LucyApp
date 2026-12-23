# Kế hoạch rollback (US-10.9 #2)

Mục tiêu: **quay lại trạng thái an toàn ≤ 10 phút**. Có hai tầng, thử tầng 1 trước vì nhanh và không cần deploy.

## Tầng 1 — Tắt bằng cờ (≤ 1–2 phút; có hiệu lực trên mọi instance ≤ 60 giây)
Cờ nằm ở `app_config` (TTL cache 60 giây). Mọi lệnh đều ghi vào nhật ký quản trị (`/admin/audit`).
```
pnpm --filter web ops show                         # xem cờ hiện tại
pnpm --filter web ops flag shop_enabled false      # tắt cửa hàng (mua hàng)
pnpm --filter web ops flag leaderboard_enabled false
pnpm --filter web ops flag payments_enabled false  # (luôn false ở giai đoạn này)
pnpm --filter web ops access registration_open false   # đóng đăng ký mới
pnpm --filter web ops access invite_required true      # hoặc chỉ cho vào bằng mã mời
```
Quay lại: cùng lệnh với `true`. Lệnh từ chối khóa không tồn tại và kiểm tra toàn bộ config bằng zod trước khi ghi.
**Không** tắt được bằng cờ: chặng/rương (lõi game) — nếu lỗi ở đó, dùng tầng 2.

## Tầng 2 — Quay lại bản build trước (≤ 10 phút)
1. Luôn giữ **artifact của bản trước** (image/thư mục `.next` + `package.json`/lockfile cùng commit). Kho này chưa gắn nền tảng deploy cụ thể — hãy ghi tên lệnh deploy thật của bạn tại đây khi chọn hạ tầng: `______`.
2. Triển khai lại bản trước. Đường dữ liệu **tương thích ngược**: không có migration phá hủy; chỉ thêm index (`db:init` idempotent) và thêm trường tùy chọn. Nếu một phiên bản tương lai thêm trường bắt buộc, phải ghi vào đây trước khi phát hành.
3. Chạy `curl -s $URL/api/health` (kỳ vọng `{"ok":true,"db":"up"}`) và `pnpm --filter web db:reconcile` (0 lệch).
4. Người dùng đang mở bản cũ: service worker hiện nút "Cập nhật"; **không** tự tải lại giữa bài học (đã sửa để chỉ reload khi người dùng bấm).

## Tầng 3 — Khôi phục dữ liệu (chỉ khi dữ liệu hỏng)
Xem `backup-restore.md`. Đây là thao tác **mất dữ liệu từ lúc backup đến hiện tại** — cần chủ sản phẩm duyệt, và nên `ops access registration_open false` trước.

## Thông báo người dùng
- Ngắn, thật, không đổ lỗi: *"Lucy đang tạm tắt [cửa hàng / đăng ký] để sửa một lỗi. Xu và vật phẩm của bạn an toàn. Chúng tôi sẽ cập nhật trong [thời gian]."*
- Kênh: banner trong app (chưa có — xem việc còn lại), trang/fanpage hỗ trợ, email nhóm beta. Nếu có ảnh hưởng ví: sau khi sửa, bù bằng `ADMIN_ADJUST` (admin → Người dùng → Điều chỉnh Xu, có lý do, ghi sổ cái + audit).
- Sau sự cố: viết postmortem ngắn (nguyên nhân, thời gian, số người ảnh hưởng, việc ngăn tái diễn) vào `docs/postmortems/`.

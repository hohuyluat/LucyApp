# Backup & khôi phục (US-0.8)

## Sao lưu
```
scripts/ops/backup.sh            # → backups/lucy-YYYYmmdd-HHMMSS.archive.gz, giữ KEEP=14 bản gần nhất
MONGODUMP_URI=mongodb://… scripts/ops/backup.sh   # dump DB từ xa bằng mongodump trên host
```
- Đặt cron **mỗi ngày** (và trước mỗi lần deploy lớn). Backup nằm cùng máy chủ **không phải backup thật**: sao ra nơi lưu trữ khác (object storage có mã hóa) — chưa có trong kho này, cần cấu hình theo hạ tầng.
- File backup chứa dữ liệu cá nhân (email, hash mật khẩu): mã hóa khi lưu, giới hạn quyền truy cập, xóa theo chính sách lưu giữ trong trang Quyền riêng tư.

## Diễn tập khôi phục (làm định kỳ, tối thiểu trước launch)
```
scripts/ops/restore-drill.sh [file]
```
Nạp backup vào DB **tạm** (không đụng DB thật), so số lượng từng collection, chạy đối soát ví, rồi xóa DB tạm. Ghi lại: thời gian khôi phục (RTO), tuổi bản backup (RPO), kết quả.

## Khôi phục thật (thảm họa)
1. `ops access registration_open false`; dừng ghi (đưa app về chế độ bảo trì nếu có).
2. Khôi phục vào DB **mới**, kiểm bằng đối soát ví, rồi trỏ `MONGODB_DB` sang DB mới. Không `--drop` lên DB đang chạy.
3. `pnpm db:init` (idempotent: tạo lại index). `pnpm --filter web db:reconcile` ⇒ 0 lệch.
4. Thông báo người dùng về khoảng dữ liệu bị mất (từ lúc backup đến sự cố).

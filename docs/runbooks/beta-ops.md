# Vận hành Beta kín (US-10.8)

Mục tiêu: 50–100 người, học được **đúng điều cần học** (PRD §3, §4.3), không phải "có nhiều người".

## 1. Mời & đóng/mở đăng ký
```
pnpm --filter web ops access invite_required true      # chỉ ai có mã mời mới đăng ký được
pnpm --filter web ops invites 60 "beta đợt 1"          # in ra 60 mã (10 ký tự, CSPRNG, dùng một lần)
pnpm --filter web ops access registration_open false   # đóng hẳn đăng ký (kể cả có mã)
pnpm --filter web ops show                             # xem trạng thái hiện tại
```
Mã dùng một lần (đã có test), gắn băm email người dùng; mọi lệnh vào nhật ký quản trị. Phát mã **từng người một** (không đăng công khai); ghi vào `note` để biết mã thuộc nhóm nào. Thay đổi có hiệu lực ≤ 60 giây.

## 2. Nhịp theo dõi hằng tuần (30 phút, cùng một ngày mỗi tuần)
1. **Funnel & KPI:** `/admin` (hoặc `pnpm --filter web db:kpi` / CSV). Đọc hoàn thành bài, retention D1/D7 theo cohort, Xu kiếm/tiêu. Chỉ số có `n < 30` bị gắn nhãn **mẫu nhỏ — đừng quyết định dựa vào nó**.
2. **Lỗi:** Sentry (nếu đã bật), `/admin/reports` (báo lỗi nội dung), `video_fallback_shown` theo lý do.
3. **Phản hồi:** `/admin/feedback` (hỏi sau bài thứ 3 và 10).
4. **Nhật ký quyết định** (bảng dưới) — mỗi thay đổi kinh tế/nội dung/UX ghi: tuần, thay đổi, **giả thuyết**, chỉ số sẽ xem, kết quả tuần sau.

| Tuần | Quyết định | Giả thuyết | Chỉ số theo dõi | Kết quả |
|---|---|---|---|---|
| | | | | |

Lưu ý đã biết: mô phỏng giá (`pricing-sim.ts`) cho thấy món hiếm nhất đạt được sau ~8 ngày chơi tối đa Xu, **ngắn hơn** mục tiêu PRD 1–2 tuần. Đây là điểm cần chỉnh sau khi có dữ liệu beta (đổi giá/`app_config`, không đổi code).

## 3. Phỏng vấn (≥ 8 người; persona Lan / Minh / Hùng — PRD §1.4)
Mỗi buổi 20–30 phút, quay màn hình nếu được phép. Câu hỏi gợi ý: bạn mở app khi nào/để làm gì; điều gì khiến bạn quay lại hoặc bỏ; Xu/cửa hàng có tạo động lực thật không; video/phụ đề có giúp nhớ từ không; chỗ nào bối rối. Ghi lại **trích dẫn nguyên văn**, không diễn giải. Lưu ở `docs/beta/interviews/` (ẩn danh: P1…P8).

## 4. Biên bản kết thúc beta (đối chiếu gate PRD §9.3)
Điền khi kết thúc; mỗi gate: đạt / không đạt / chưa đủ dữ liệu, kèm số liệu và `n`.
| Gate (PRD §9.3) | Ngưỡng | Số đo | n | Kết luận |
|---|---|---|---|---|
| _(sao chép từng gate từ PRD §9.3)_ | | | | |

Danh sách việc phải làm trước Production: (1) … (2) … — gồm mọi mục chưa ✅ trong `launch-checklist.md`, `security-review.md`, `a11y-review.md`.

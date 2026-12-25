# Rà soát trợ năng (US-10.2)

**Cách đo:** `@axe-core/playwright` (WCAG 2 A/AA + 2.1 A/AA) chạy trong `apps/web/e2e/ui.spec.ts`, mobile (Pixel 5) + desktop; khẳng định **0 lỗi mức serious/critical**.

## Đã quét tự động (đạt)
Công khai: `/`, `/terms`, `/privacy`, `/virtual-items`, `/cookies`, `/contact`, `/sources`, `/forgot-password`, `/offline`.
Sau đăng nhập: trang chính (bản đồ vùng), `/shop`, `/inventory`, `/profile`.

Luyện đề, ôn tập, nhà Lucy, phòng chủ đề, khu giải trí và trang quản trị cũng có quét axe trong file test riêng (`exam`, `review`, `house`, `life`, `arcade`, `admin`). Giao diện đổi bảng màu ngày 2026-12-25: **phải chạy lại toàn bộ** rồi mới coi là đạt.

## Lỗi tìm thấy và đã sửa nhờ quét này
1. `/contact`: liên kết `mailto` chỉ phân biệt bằng màu (axe `link-in-text-block`) → liên kết trong văn bản luôn gạch chân.
2. Bản đồ vùng: `aria-label` của nút không chứa chữ hiển thị (axe `label-content-name-mismatch`, WCAG 2.5.3) → bỏ `aria-label`, chữ đọc được lấy từ nội dung + mô tả `sr-only`.
3. Nút nguy hiểm đỏ (`.btn3d.bad`): tương phản chữ trắng chưa đủ AA → đổi sang đỏ đậm hơn, đạt ≥ 4,5:1.
4. Công tắc "Giảm hiệu ứng chuyển động" không đổi trạng thái ngay (đợi server) → cập nhật lạc quan, hoàn lại nếu lỗi.

## Kiểm tra hành vi (Playwright)
- Skip-link ("Bỏ qua điều hướng") là phần tử focus đầu tiên và nhảy tới `#main`.
- 360 px: không tràn ngang; vùng chạm của BottomNav ≥ 44×44 px.
- "Giảm hiệu ứng" đặt `html[data-reduced=1]`; CSS cũng tôn trọng `prefers-reduced-motion`.
- Phản hồi đúng/sai nằm trong `role="status"`; tiến độ có `role="progressbar"`.
- Game REPLY: đồng hồ 5 giây chỉ ở đây; "Không giới hạn thời gian" trong Hồ sơ tắt đồng hồ và không đổi thưởng.

## CHƯA kiểm tra (đừng coi là đã đạt)
- **Axe không thay thế kiểm thủ công.** Chưa thử bằng trình đọc màn hình thật (NVDA/VoiceOver/TalkBack).
- Axe mới quét các trang tĩnh sau đăng nhập; **chưa quét màn hình đang chơi** (Thẻ Thử Thách, 4 mini-game, Rương, modal lên level) — Playwright chơi được các màn này, chỉ chưa gắn quét axe vào từng bước (A11Y-1).
- Tương phản của trạng thái hover/disabled/focus và trên nền động chưa đo từng cặp; chữ phóng 200% chưa kiểm (A11Y-2).
- Clip ti vi trong nhà Lucy chưa có phụ đề; thẻ video ẩn với trình đọc màn hình.
- Phụ đề video: có bản En/Vi và chuyển Ẩn/Hiện; không có caption chính thức của YouTube trong iframe (không kiểm soát được).
- Bàn phím trong mini-game BLOCKS (ghép khối): thao tác bằng Tab+Enter chạy được vì là `button`, chưa có phím tắt.

## Danh sách còn lại
| ID | Nội dung | Chủ | Hạn |
|---|---|---|---|
| A11Y-1 | Thêm quét axe vào từng bước của `play.spec.ts` (thẻ, câu hỏi, kết quả chặng, rương, modal lên level) | Dev | trước launch |
| A11Y-2 | Kiểm tay: zoom 200%, high-contrast, đọc màn hình ≥ 1 luồng chính trên iOS + Android | Dev + tester | trước launch |

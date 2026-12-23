# EPIC-09 · Analytics & KPI

**Mục tiêu:** đo được các KPI (hoàn thành bài, retention, sức khỏe kinh tế game) bằng dữ liệu thật; có bảng điều khiển để ra quyết định sau beta.
**Ưu tiên:** P0 (9.1) · P1 (còn lại) · **Phase:** 2 (9.1), 3 (còn lại) · **Tham chiếu:** FR-11, PRD §4, TS §9, G-18

---

---

---

---

---

### US-9.1 · Thu thập sự kiện (client + server)
> P0 | 5 | Phase 2 | deps: US-1.3, US-0.6 | trace: FR-11, TS §9

**Là** chủ sản phẩm, **tôi muốn** mọi hành vi quan trọng được ghi lại đúng chuẩn, **để** đo funnel và KPI.

**Tiêu chí nghiệm thu**
1. Module `track(name, props)` ở client và server; client gửi lô qua `POST /api/events` (gom ≤ 20 sự kiện/lần, dùng `sendBeacon` khi đóng tab); server validate tên + thuộc tính theo schema zod (từ chối sự kiện lạ).
2. Sự kiện **quan trọng về tiền/thưởng** (`day_completed`, `topup_succeeded`, `reminder_sent`) do **server** ghi, không tin client.
3. `analytics_events` có TTL 180 ngày; không chứa PII thô (không email/tên).
4. Mỗi sự kiện trong TS §9 có ít nhất một điểm gắn trong code (kiểm bằng test/lint danh sách sự kiện).
5. Tôn trọng tùy chọn từ chối đo lường trong Cài đặt (nếu bật, chỉ ghi sự kiện server bắt buộc).

---

### US-9.2 · Job tổng hợp KPI
> P1 | 5 | Phase 3 | deps: US-9.1 | trace: PRD §4.1

**Là** chủ sản phẩm, **tôi muốn** các chỉ số được tính sẵn theo ngày, **để** dashboard nhanh và nhất quán.

**Tiêu chí nghiệm thu**
1. Aggregation hằng ngày tính: Tỉ lệ hoàn thành bài, Retention D1/D7/D30 theo cohort đăng ký, số bài/người dùng hoạt động/ngày, phân bố level (% đạt Lv5/10/MAX), **sức khỏe kinh tế** (Xu kiếm vs chi, % người mua ≥ 1 vật phẩm, tỉ lệ chạm trần Xu/ngày, số ngày trung vị tới món đầu tiên), tỉ lệ dùng fallback video, funnel `lesson_started → stage_completed(1,2,3) → lesson_completed`.
2. Định nghĩa **đúng** như PRD §4.1 (có test với bộ sự kiện giả có đáp án biết trước).
3. Kết quả lưu collection tổng hợp, chạy lại được cho khoảng ngày bất kỳ (backfill).
4. Ngày theo múi giờ **local của user** cho tỉ lệ hoàn thành/retention.

---

### US-9.3 · Dashboard KPI cho Admin
> P1 | 5 | Phase 3 | deps: US-9.2, US-8.1 | trace: FR-11

**Là** chủ sản phẩm, **tôi muốn** một trang xem KPI và funnel, **để** biết sản phẩm đang chạy thế nào.

**Tiêu chí nghiệm thu**
1. Trang `/admin/metrics`: thẻ KPI (so với mục tiêu: xanh/vàng/đỏ), biểu đồ theo ngày, funnel, phân bố level, thẻ sức khỏe kinh tế, top từ bị sai nhiều, top từ bị báo lỗi.
2. Bộ lọc khoảng ngày và cohort đăng ký; hiển thị cỡ mẫu (n) cạnh mỗi tỉ lệ và cảnh báo "mẫu nhỏ" khi n < 30.
3. Xuất CSV.

---

### US-9.4 · Thu thập phản hồi trong ứng dụng (beta)
> P1 | 2 | Phase 3 | deps: US-9.1 | trace: PRD §4.3

**Là** chủ sản phẩm, **tôi muốn** hỏi ý kiến người dùng beta, **để** có dữ liệu định tính bổ sung cho số liệu.

**Tiêu chí nghiệm thu**
1. Sau bài hoàn thành thứ 3 và thứ 10: câu hỏi 1–5 sao "Bạn thấy bài học thế nào?" + ô góp ý tùy chọn; mỗi mốc hỏi một lần, có thể bỏ qua.
2. Phản hồi lưu với `user_id`, `lesson_id`, điểm; Admin xem danh sách và điểm trung bình theo zone/độ khó.

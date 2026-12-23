# EPIC-08 · Admin & Vận hành nội dung

**Mục tiêu:** công cụ để *người vận hành* kiểm duyệt, sửa nội dung, xử lý báo lỗi, quản lý cửa hàng và điều chỉnh Xu — thay cho việc sửa DB bằng tay. Clip video tuyển chọn (Clip Studio) là **tùy chọn P1**.
**Ưu tiên:** P0 (8.1, 8.2) · P1 (còn lại) · **Phase:** 2 (8.1, 8.2), 3–4 (còn lại) · **Tham chiếu:** FR-10, G-08, BR-14, TS §5 (Admin)

> Giao diện Admin dùng UI phẳng tối giản, tại `/admin`, chỉ `role=admin`.

---

---

---

---

---

---

---

---

### US-8.1 · Phân quyền Admin & nhật ký thao tác
> P0 | 3 | Phase 2 | deps: US-1.3 | trace: FR-10, TS §2.7

**Là** chủ sản phẩm, **tôi muốn** chỉ admin mới vào được khu quản trị và mọi thao tác được ghi lại, **để** an toàn và truy vết được.

**Tiêu chí nghiệm thu**
1. `/admin/*` và `/api/admin/*` yêu cầu `role=admin`; user thường → `403`; test cho từng route.
2. Cấp quyền admin chỉ qua script/CLI (không có API tự nâng quyền).
3. Mọi thao tác ghi (publish, sửa nội dung, điều chỉnh ví, sửa shop) ghi `admin_audit_logs {admin_id, action, target, diff, ts}`.
4. Màn hình xem nhật ký có lọc theo admin/hành động/ngày.

---

### US-8.2 · Danh sách bài học, QA checklist, publish
> P0 | 5 | Phase 2 | deps: US-8.1, US-2.7 | trace: BR-14, G-08

**Là** Curator, **tôi muốn** thấy trạng thái từng bài và duyệt/publish, **để** kiểm soát nội dung tới người chơi.

**Tiêu chí nghiệm thu**
1. Bảng bài: `lesson_id`, zone, độ khó, trạng thái (DRAFT/REVIEWED/PUBLISHED), kết quả QA (PASS/WARN/FAIL), tỉ lệ từ có hình / audio dạng FILE / clip, số báo lỗi mở.
2. Trang chi tiết bài có checklist duyệt (nghĩa, loại từ, ví dụ, cloze, ảnh, audio, giấy phép nguồn) và nút "Đánh dấu đã duyệt" (ghi `reviewed_by/at`).
3. Chỉ publish được khi QA = PASS (WARN cần ghi lý do) và đã REVIEWED; Unpublish luôn có.
4. Xem trước bài đúng như người chơi thấy (dùng component thật, không ghi tiến độ ai).

---

### US-8.3 · Chỉnh sửa nội dung từ vựng
> P1 | 5 | Phase 3 | deps: US-8.2, US-2.1 | trace: G-23

**Là** Curator, **tôi muốn** sửa trực tiếp lỗi nội dung, **để** khắc phục nhanh sau khi người chơi báo.

**Tiêu chí nghiệm thu**
1. Form sửa mọi trường văn bản (nghĩa, phiên âm, ví dụ, cloze, ghi chú) với validator US-2.1 chạy khi lưu.
2. Không cho đổi `word_id`; đổi `pos` cảnh báo ảnh hưởng tới nhiễu; thay audio bằng cách **tải file lên** hoặc chuyển sang giọng trình duyệt (`tts='BROWSER'`) — không có bước sinh tự động.
3. Lưu → ghi diff vào `admin_audit_logs`; bài đã publish: thay đổi có hiệu lực ngay cho phiên mới, phiên đang chơi dùng bản đã chốt trong `lesson_session`.

---

### US-8.4 · Clip Studio: chọn clip, cắt đoạn, nhập phụ đề thật
> P1 | 8 | Phase 3 | deps: US-8.1, US-2.1 | trace: G-01, G-02, DEC-09, R-01

**Là** Curator, **tôi muốn** một công cụ nhập clip nhanh, **để** gắn video + phụ đề thật cho 450 từ trong thời gian chấp nhận được.

**Tiêu chí nghiệm thu**
1. Với một từ: dán URL/ID YouTube → hiển thị player nhúng; nút "Đặt Start/End tại vị trí hiện tại", nhập giây thủ công, nút "Xem thử đoạn" phát đúng `[start,end]` và lặp.
2. Bắt buộc nhập `subtitle_en` (dán lời thoại thật); `subtitle_vi` nhập tay hoặc dán; kiểm tra tự động: `5 ≤ end−start ≤ 10`, phụ đề chứa từ (hoặc biến cách) — cảnh báo nếu không.
3. Kiểm tra khả dụng khi lưu: video tồn tại và `embeddable` (oEmbed hoặc YouTube Data API); không đạt → không cho lưu và giải thích.
4. Chế độ "hàng loạt": danh sách từ của một bài, phím tắt chuyển từ kế, đánh dấu "không có clip" (dùng thẻ Ảnh+Audio); hiển thị tiến độ x/15 và tỉ lệ coverage.
5. Ghi nhận nguồn clip (kênh, giấy phép nếu có) vào `video_clip.source` để phục vụ rà soát bản quyền.
6. **Cố gắng đo:** thời gian trung bình/clip được ghi (client timer) để cập nhật ước lượng R-01.

---

### US-8.5 · [Làm sau] Job kiểm tra sức khỏe video định kỳ
> P1 | 5 | Later | deps: US-8.4, US-0.9 | trace: NFR-04, G-02

**Là** chủ sản phẩm, **tôi muốn** hệ thống tự phát hiện clip chết, **để** người học không gặp video lỗi.

**Tiêu chí nghiệm thu**
1. `/api/cron/video-health` mỗi ngày kiểm từng clip (trạng thái, `embeddable`, quốc gia bị chặn nếu API cho biết) trong hạn mức API; ghi `video_clip.health {status, checked_at, reason}`.
2. Clip `BROKEN` → player bỏ qua YouTube và dùng fallback ngay (US-3.9.6) và hiển thị trong Admin để curator thay.
3. Báo cáo: số clip hỏng, ngày bị ảnh hưởng nhiều nhất; cảnh báo khi > 10% clip của một ngày hỏng.
4. Tôn trọng hạn mức YouTube API; chạy theo lô, có resume.

---

### US-8.6 · Xử lý báo lỗi nội dung từ người dùng
> P1 | 3 | Phase 3 | deps: US-8.1, US-3.11 | trace: R-07

**Là** Curator, **tôi muốn** thấy các báo lỗi, **để** sửa nhanh và cải thiện chất lượng.

**Tiêu chí nghiệm thu**
1. Người học có nút "Báo lỗi" ở thẻ từ/câu hỏi (`WRONG_MEANING`, `WRONG_AUDIO`, `BAD_VIDEO`, `TYPO`, `OTHER` + ghi chú ≤ 200 ký tự); giới hạn 10 báo cáo/ngày/user.
2. Admin xem danh sách theo từ (gộp trùng), liên kết thẳng tới form sửa; đổi trạng thái `OPEN/FIXED/REJECTED`.
3. Từ có ≥ 5 báo cáo `OPEN` được đánh dấu nổi bật.

---

### US-8.7 · Quản trị danh mục cửa hàng
> P1 | 3 | Phase 4 | deps: US-8.1 | trace: FR-08

**Là** chủ sản phẩm, **tôi muốn** thêm/sửa/tắt vật phẩm, **để** làm mới cửa hàng không cần deploy.

**Tiêu chí nghiệm thu**
1. CRUD `shop_items` (sku, loại, slot, giá + tiền tệ, ảnh, độ hiếm, `pro_only`, `is_active`, thứ tự); validate bằng zod.
2. Tắt vật phẩm không xóa khỏi kho người đã mua; **không cho sửa giá/loại** của sản phẩm đã có người mua (chỉ tắt và tạo SKU mới).
3. Tải ảnh asset lên R2 từ giao diện.

---

### US-8.8 · Tra cứu ví & điều chỉnh Xu/vật phẩm thủ công
> P1 | 5 | Phase 4 | deps: US-8.1, US-6.1, US-6.13 | trace: BR-10, BR-12

**Là** nhân viên hỗ trợ, **tôi muốn** tra cứu và sửa sai sót về Xu/vật phẩm, **để** giải quyết khiếu nại nhanh và đúng.

**Tiêu chí nghiệm thu**
1. Tìm theo email: xem hồ sơ, số dư, sổ cái Xu, kho đồ, các phiên gần đây.
2. Điều chỉnh Xu (cộng/trừ, `ADMIN_ADJUST`) và tặng/thu hồi vật phẩm (`grantItem`/`consumeItem` với `source=ADMIN`) **bắt buộc có lý do**, đi qua các service US-6.1/6.13 với khóa idempotency `ADJ:{admin}:{uuid}`; không cho làm số dư âm.
3. Mọi thao tác ghi `admin_audit_logs`; chỉ hiển thị thông tin cần thiết (che bớt dữ liệu cá nhân không liên quan).

### US-8.9 · Nhập từ vựng: nguồn mở và file của admin
> P1 | 8 | Now | deps: US-8.2, US-2.2 | trace: FR-02

**Là** quản trị viên, **tôi muốn** nạp từ vựng từ nguồn mở hoặc từ file tôi chuẩn bị, **để** kho từ đủ lớn cho game và học.

**Tiêu chí nghiệm thu**
1. Nguồn mở (`pnpm --filter web content import-open`): danh sách TSL/NGSL (CC BY-SA 4.0), nghĩa Việt từ Wiktionary tiếng Việt (CC BY-SA), câu ví dụ từ Tatoeba (CC BY 2.0 FR). Dựng bằng luật thuần, không AI; mỗi từ ghi nguồn và giấy phép. Bài nhập vào luôn là **bản nháp**.
2. Trang `/admin/import`: tải file mẫu `.xlsx` (có sheet hướng dẫn) hoặc `.csv`; kiểm tra trước (không ghi), báo lỗi từng dòng, từ đã có, từ lẻ; bắt buộc ghi giấy phép và người ghi công.
3. Từ trùng với kho bị bỏ qua; 15 từ cùng vùng thành một bài; vùng TOEIC được thêm nếu chưa có.
4. Duyệt và phát hành hàng loạt tại `/admin/lessons` (vẫn cần QA và xác nhận).

### US-8.10 · Quản lý tài khoản
> P1 | 5 | Now | deps: US-8.1, US-1.3 | trace: FR-01

**Là** quản trị viên, **tôi muốn** tìm, tạo, khóa và xử lý tài khoản người dùng, **để** hỗ trợ và xử lý vi phạm.

**Tiêu chí nghiệm thu**
1. Danh sách có tìm kiếm, lọc trạng thái (hoạt động / đã khóa / đã xóa) và phân trang.
2. Tạo tài khoản kèm mật khẩu tạm (hiện một lần); khóa thu hồi mọi phiên và chặn đăng nhập; đặt lại mật khẩu và đăng xuất mọi thiết bị.
3. Xóa tài khoản là ẩn danh hóa, phải gõ lại email.
4. Không thao tác được trên tài khoản admin; mọi thao tác ghi nhật ký kèm lý do.

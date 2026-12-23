# EPIC-01 · Auth, Onboarding & Profile

**Mục tiêu:** người chơi đăng ký/đăng nhập an toàn, thiết lập hồ sơ + múi giờ, nhận quà tân thủ (Xu + vật phẩm), quản lý hồ sơ/cài đặt/dữ liệu cá nhân.
**Ưu tiên:** P0 · **Phase:** 1–4 · **Màn hình:** 1 (Onboarding), 7 (Hồ sơ) · **Tham chiếu:** FR-01, NFR-05, BR-15, BR-16
**Làm sau:** xác minh email (US-1.2), Web Push (US-1.7).

> Lưu ý lịch: form Auth (US-1.1, 1.3) làm ở Phase 1 bằng UI tối giản; Onboarding 3D (US-1.6) chỉ làm sau khi có thư viện Game UI ở EPIC-03.

---

---

---

---

---

---

---

### US-1.1 · Đăng ký bằng Email/Mật khẩu
> P0 | 3 | Phase 1 | deps: US-0.2, US-0.6, US-1.12 | trace: FR-01, NFR-05

**Là** người học mới, **tôi muốn** đăng ký bằng email và mật khẩu, **để** lưu tiến độ học.

**Tiêu chí nghiệm thu**
1. Given email chưa tồn tại và mật khẩu ≥ 8 ký tự, When gửi form, Then tạo user (`level=1`, `total_xp=0`, ví 0 Xu, `role=user`), mật khẩu băm **argon2id**, đăng nhập luôn.
2. Given email đã tồn tại, Then trả thông báo chung không tiết lộ email có tồn tại hay không (chống dò tài khoản) ở luồng quên mật khẩu; ở đăng ký trả `EMAIL_TAKEN` kèm gợi ý đăng nhập.
3. Email được chuẩn hóa (trim, lowercase); trùng không phân biệt hoa thường bị chặn bởi unique index.
4. Request vượt rate-limit → `429`.
5. Sự kiện `signup_completed` được ghi.

---

### US-1.2 · [Làm sau] Xác minh email
> P1 | 2 | Later | deps: US-1.1, US-5.7 | trace: FR-01, BR-17

**Là** người học, **tôi muốn** xác minh email, **để** nhận nhắc học qua email và khôi phục mật khẩu.

**Tiêu chí nghiệm thu**
1. Sau đăng ký gửi email chứa link một lần (token ngẫu nhiên, lưu hash, TTL 24h).
2. Given link hợp lệ, Then `email_verified_at` được đặt; link dùng lại/hết hạn hiển thị hướng dẫn gửi lại.
3. Có nút "Gửi lại email xác minh" giới hạn 3 lần/giờ.
4. Email nhắc học và đặt lại mật khẩu chỉ gửi tới email **đã xác minh**.

---

### US-1.3 · Đăng nhập, phiên làm việc, đăng xuất
> P0 | 5 | Phase 1 | deps: US-1.1 | trace: FR-01, NFR-05, DEC-12

**Là** người học, **tôi muốn** đăng nhập và được giữ đăng nhập an toàn, **để** không phải nhập lại mỗi ngày.

**Tiêu chí nghiệm thu**
1. Đăng nhập đúng → cookie access JWT (15 phút) + refresh (30 ngày, xoay vòng) `HttpOnly; Secure; SameSite=Lax`.
2. Refresh token chỉ lưu dạng hash trong `auth_sessions`; dùng lại token đã xoay → **thu hồi cả family** và buộc đăng nhập lại.
3. Đăng xuất thu hồi session hiện tại; có "Đăng xuất mọi thiết bị".
4. Sai mật khẩu trả thông báo chung; > 5 lần sai/15 phút theo (IP+email) → `429`.
5. Middleware bảo vệ route: chưa đăng nhập → chuyển hướng/401; `role=admin` chỉ truy cập `/admin`.

---

### US-1.4 · Đăng nhập Google OAuth
> P1 | 3 | Phase 2 | deps: US-1.3 | trace: FR-01

**Là** người học, **tôi muốn** đăng nhập bằng Google, **để** vào nhanh không cần mật khẩu.

**Tiêu chí nghiệm thu**
1. Given Google trả email đã xác minh, When chưa có user, Then tạo user (`email_verified_at` = now, `auth_providers=['google']`).
2. Given email đã có tài khoản mật khẩu, Then liên kết provider vào tài khoản đó (không tạo trùng).
3. Hủy cấp quyền/lỗi OAuth → quay về trang đăng nhập kèm thông báo.

---

### US-1.5 · Quên & đặt lại mật khẩu
> P1 | 3 | Phase 3 | deps: US-1.1, US-5.7 | trace: FR-01, G-15

**Là** người chơi, **tôi muốn** đặt lại mật khẩu khi quên, **để** không mất tài khoản.

**Tiêu chí nghiệm thu**
1. Nhập email → luôn hiển thị "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn"; email gửi tới địa chỉ của tài khoản (chưa yêu cầu xác minh email ở giai đoạn này).
2. Token một lần, TTL 30 phút, lưu hash; dùng xong thu hồi toàn bộ session cũ.
3. Mật khẩu mới phải đạt chính sách; rate-limit theo IP+email; có Turnstile.

---

### US-1.6 · Onboarding & quà tân thủ
> P0 | 5 | Phase 2 | deps: US-1.3, US-3.1, US-3.2, US-3.4, US-6.1, US-6.13, US-1.9 | trace: FR-01, BR-15, Màn hình 1

**Là** người chơi mới, **tôi muốn** được Cú dẫn qua vài bước thiết lập và nhận quà, **để** bắt đầu chơi nhanh và thấy ngay phần thưởng.

**Tiêu chí nghiệm thu**
1. Bước 1: nhập tên hiển thị (2–20 ký tự, lọc từ không phù hợp) và chọn huy hiệu mục tiêu 500+/750+/850+ (`toeic_target`, quyết định dải độ khó mặc định). Bước 2: múi giờ (tự nhận từ trình duyệt, đổi được) — dùng cho streak và trần Xu/ngày.
2. Hoàn tất → `onboarding.completed_at` được đặt; quà tân thủ gồm **+50 Xu** (`WELCOME:{user}`) và **1 vật phẩm khởi đầu** (`starter_item` trong config) qua dịch vụ tặng vật phẩm (`GIFT:{user}:welcome`); gọi lại không cấp thêm.
3. Rương mở bằng hoạt ảnh; vật phẩm khởi đầu tự trang bị cho Cú.
4. Thoát giữa chừng → vào lại tiếp tục từ bước đang dở; người đã onboard không thấy lại.
5. Ghi sự kiện `onboarding_completed`.

---

### US-1.7 · [Làm sau] Quản lý đăng ký Web Push
> P1 | 3 | Later | deps: US-1.3, US-0.6 | trace: FR-06, R-05

**Là** người học, **tôi muốn** bật/tắt thông báo đẩy, **để** nhận nhắc đúng giờ.

**Tiêu chí nghiệm thu**
1. Service worker đăng ký push với khóa VAPID; `POST /api/me/push-subscription` lưu `endpoint/keys`; `DELETE` xóa.
2. Xử lý đủ trạng thái quyền: `default / granted / denied`; `denied` hiển thị hướng dẫn bật lại trong cài đặt trình duyệt.
3. Trên iOS Safari chưa cài PWA → hiển thị hướng dẫn "Thêm vào Màn hình chính" thay vì nút bật Push.
4. Khi subscription đổi (`pushsubscriptionchange`) → tự cập nhật.

---

### US-1.8 · Màn hình Hồ sơ
> P1 | 5 | Phase 3 | deps: US-1.9, US-3.3, US-3.4, US-7.1 | trace: Màn hình 7

**Là** người chơi, **tôi muốn** xem thành tích và chỉnh cài đặt, **để** theo dõi tiến bộ và cá nhân hóa.

**Tiêu chí nghiệm thu**
1. Bảng 4 ô: Level + danh hiệu (có nhãn MAX khi đạt đỉnh), Tổng XP, Số từ thuộc (`mastered`), Streak kỷ lục (+ số Khiên); số liệu khớp dữ liệu.
2. Sân khấu Avatar + Cú hiển thị các món **đang trang bị**; có lối vào "Kho đồ" (US-6.8).
3. Toggle nhạc nền/SFX lưu vào `settings` và có hiệu lực ngay; đổi múi giờ/mục tiêu (US-1.9).
4. Liên kết "Nguồn dữ liệu" (US-2.12), "Đăng xuất", "Xóa tài khoản" (US-1.10).
5. Có đủ trạng thái loading/lỗi (US-3.16).

---

### US-1.9 · Cập nhật mục tiêu, múi giờ, cài đặt
> P0 | 2 | Phase 2 | deps: US-1.3 | trace: FR-01

**Là** người chơi, **tôi muốn** đổi múi giờ, mục tiêu, nhạc/SFX, **để** phù hợp với tôi.

**Tiêu chí nghiệm thu**
1. `PATCH /api/me/settings` validate `timezone` thuộc IANA, `toeic_target` ∈ {500,750,850}, `music`/`sfx` boolean.
2. Đổi múi giờ không làm mất streak đã có và không cho đếm một ngày lịch hai lần (kiểm tra theo `last_completed_date` đã ghi); trần Xu/ngày tính theo ngày lịch mới từ lần ghi kế tiếp.
3. Đổi mục tiêu ảnh hưởng độ khó từ lần chọn bài kế tiếp (không đổi bài đang chơi dở).

---

### US-1.10 · Xuất dữ liệu & xóa tài khoản
> P1 | 3 | Phase 4 | deps: US-1.3, US-6.1 | trace: BR-16, NFR-09

**Là** người học, **tôi muốn** tải dữ liệu của mình và xóa tài khoản, **để** kiểm soát dữ liệu cá nhân.

**Tiêu chí nghiệm thu**
1. `GET /api/me/export` trả JSON hồ sơ, tiến độ, giao dịch của chính user.
2. Xóa tài khoản yêu cầu nhập lại mật khẩu (hoặc xác nhận Google); sau xóa: thu hồi mọi session, xóa push subscription, ẩn danh hóa email/tên; sổ cái tài chính giữ lại với `user_id` đã ẩn danh.
3. Người dùng bị xóa không xuất hiện trong bảng xếp hạng.

---

### US-1.11 · Chống lạm dụng đăng ký
> P1 | 3 | Phase 3 | deps: US-1.1 | trace: G-15

**Là** chủ sản phẩm, **tôi muốn** hạn chế tạo nhiều tài khoản để ăn thưởng, **để** kinh tế game không bị khai thác.

**Tiêu chí nghiệm thu**
1. Cloudflare Turnstile ở form đăng ký/quên mật khẩu.
2. Chặn domain email dùng một lần (danh sách cấu hình được).
3. Rate-limit đăng ký theo IP (mặc định 5/giờ); vượt → `429`.
4. Thưởng tân thủ chỉ cấp một lần/tài khoản (US-1.6.2) và tài khoản chưa xác minh email vẫn nhận (BR-15) — **ghi nhận rủi ro** và theo dõi bằng báo cáo số tài khoản theo IP.

---

### US-1.12 · Đồng ý Điều khoản & Chính sách quyền riêng tư khi đăng ký
> P0 | 1 | Phase 1 | deps: — | trace: NFR-09, §7

**Là** chủ sản phẩm, **tôi muốn** ghi nhận sự đồng ý của người dùng, **để** tuân thủ quy định bảo vệ dữ liệu cá nhân.

**Tiêu chí nghiệm thu**
1. Form đăng ký có checkbox bắt buộc kèm link Điều khoản/Quyền riêng tư (nội dung hoàn thiện ở US-10.4; trước đó là trang placeholder).
2. Lưu `consent { terms_version, accepted_at }` trong `users`.

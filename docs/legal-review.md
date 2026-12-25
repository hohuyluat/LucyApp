# Ghi chú rà soát văn bản pháp lý (US-10.4)

## Hiện trạng
Bốn văn bản nằm ở `apps/web/src/content/legal.ts` và được hiển thị ở `/terms`, `/privacy`, `/virtual-items`, `/cookies`; thêm `/contact` và `/sources` (nguồn dữ liệu & giấy phép, lấy từ DB). Mỗi văn bản có cờ `draft: true` và hiện nhãn **bản nháp**. Liên kết có ở chân trang và form đăng ký; người dùng phải đồng ý điều khoản khi đăng ký (`accept_terms`), phiên bản lưu ở `consent.terms_version`; tăng `access.terms_version` trong `app_config` ⇒ buộc đồng ý lại ở lần đăng nhập kế tiếp.

## Điều phải làm trước khi ra công chúng (không thể do kỹ thuật tự quyết)
1. **Tư vấn pháp lý** cho Điều khoản và Chính sách quyền riêng tư, đối chiếu **Nghị định 13/2023/NĐ-CP** (bảo vệ dữ liệu cá nhân): mục đích, cơ sở pháp lý, quyền của chủ thể dữ liệu, thời hạn lưu giữ, bên xử lý, chuyển dữ liệu ra nước ngoài (nếu host/email/Sentry ở nước ngoài), quy định về người dưới 16 tuổi.
2. Chủ sản phẩm đọc và duyệt từng văn bản; **gỡ cờ `draft`** sau khi duyệt.
3. Đặt `NEXT_PUBLIC_CONTACT_EMAIL` thật (mặc định là địa chỉ giả `support@lucy.example`).
4. Điều khoản vật phẩm ảo phải khớp thực tế: **Xu chỉ kiếm bằng cách chơi, không quy đổi ra tiền**; khi bật thanh toán sau này phải bổ sung Chính sách hoàn tiền và rà lại.
5. Trang Nguồn dữ liệu phải khớp giấy phép thật của từng mẩu nội dung (`pnpm --filter web content licenses`) — kho hiện dựng từ Tatoeba, Wiktionary và các bộ dữ liệu luyện đề; còn 2 bài `DEV-FIXTURE` phải gỡ trước khi lên production.
6. Hình và phim trong cảnh 3D khai ở `lib/scene-credits.ts`: ảnh chất liệu Poly Haven (CC0), Blue Marble của NASA, clip của VOA và NASA (phạm vi công cộng). Riêng *Big Buck Bunny* là **CC BY 3.0, bắt buộc ghi công**: phải giữ dòng ghi công cạnh ti vi và ở `/sources`.

## Đã bảo đảm bằng kỹ thuật (để luật sư dễ rà)
- Xuất dữ liệu cá nhân (JSON, không chứa hash mật khẩu) và xóa tài khoản (cần mật khẩu; ẩn danh hóa, giữ sổ cái để đối soát) — có test + E2E.
- Tùy chọn **tắt đo lường hành vi** trong Hồ sơ; sự kiện tiền/thưởng vẫn được ghi vì chống gian lận (đã nêu ở trang Cookie & đo lường). Props sự kiện qua whitelist, không có PII.
- Không dùng cookie quảng cáo/bên thứ ba; YouTube nhúng bằng `youtube-nocookie.com`. Cookie phiên là `httpOnly`.
- Không dùng AI trong sản phẩm và khi dựng nội dung (rào chắn CI `no-ai`).

## Không thuộc phạm vi kiểm của kỹ thuật
Tính hợp pháp của nội dung văn bản, nghĩa vụ đăng ký/thông báo với cơ quan quản lý (nếu có), chính sách với người dùng dưới độ tuổi quy định.

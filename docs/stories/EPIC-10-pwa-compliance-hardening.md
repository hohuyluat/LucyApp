# EPIC-10 · PWA, Pháp lý & Hardening

**Mục tiêu:** sẵn sàng phát hành: cài được như app, đạt trợ năng/hiệu năng, tuân thủ pháp lý (kể cả giấy phép nguồn dữ liệu), được rà soát bảo mật, test E2E/tải, vận hành beta và launch có kiểm soát.
**Ưu tiên:** P0/P1 · **Phase:** 3–4 · **Tham chiếu:** FR-13, NFR-06…NFR-15, G-22, G-26

---

---

---

---

---

---

---

---

### US-10.1 · PWA: manifest, service worker, cài đặt, cache bài đang chơi
> P1 | 5 | Phase 3 | deps: US-3.6 | trace: NFR-12

**Là** người chơi, **tôi muốn** cài app ra màn hình chính và dùng khi mạng chập chờn, **để** chơi ở mọi nơi.

**Tiêu chí nghiệm thu**
1. `manifest.webmanifest` (tên, icon 192/512/maskable, `display: standalone`, theme color); Lighthouse PWA "installable".
2. Service worker: precache shell; **runtime cache** audio/ảnh của bài đang chơi (cache-first, giới hạn dung lượng); API `GET` network-first; không cache request ghi.
3. Banner "Bạn đang offline" và vô hiệu hóa hành động cần mạng; online lại tự khôi phục.
4. Gợi ý cài đặt (A2HS) tinh tế sau bài đầu tiên; hướng dẫn riêng cho iOS.
5. Cập nhật SW không làm mất phiên chơi đang dở (thông báo "Có phiên bản mới" thay vì tự reload).

---

### US-10.2 · Rà soát trợ năng
> P1 | 5 | Phase 4 | deps: US-3.14, US-4.2 | trace: NFR-06

**Là** người học có nhu cầu trợ năng, **tôi muốn** dùng được các luồng chính, **để** không bị bỏ lại phía sau.

**Tiêu chí nghiệm thu**
1. axe/Lighthouse không có lỗi mức Serious/Critical ở: Onboarding, Bản đồ, Thẻ Thử Thách, 4 mini-game, Rương, Cửa hàng.
2. Tương phản đạt AA (kiểm các cặp: chữ trắng/vàng trên cam, vàng kem, nút xanh/đỏ); điều hướng bàn phím đầy đủ; focus nhìn thấy; nhãn ARIA cho nút icon và vùng live cho phản hồi đúng/sai.
3. `prefers-reduced-motion` tắt pháo hoa/rung/nhún/lửa; cài đặt "Không giới hạn thời gian" cho Part 2 hoạt động; chữ phóng 200% không vỡ layout.
4. Danh sách vấn đề còn lại (nếu có) được ghi và có chủ.

---

### US-10.3 · Ngân sách hiệu năng & test thiết bị tầm thấp
> P1 | 5 | Phase 4 | deps: US-3.14 | trace: NFR-13, R-08

**Là** người học dùng Android tầm trung, **tôi muốn** app mượt, **để** không bị giật khi chơi.

**Tiêu chí nghiệm thu**
1. Lighthouse CI chặn merge khi: JS ban đầu > 250 KB gzip, LCP > 2,5 s (4G giả lập), CLS > 0,1.
2. Test thực tế trên ≥ 2 thiết bị Android tầm trung/thấp + 1 iPhone đời cũ: hiệu ứng nút, pháo hoa, Lottie đạt ~60 fps (đo bằng Performance trace); nếu không đạt → tự giảm hiệu ứng (mức "Hiệu ứng nhẹ") theo thiết bị/Cài đặt.
3. Lottie/Framer Motion/Rive được tải lười; ảnh/audio có kích thước theo US-2.4/2.5.

---

### US-10.4 · Trang pháp lý & chính sách
> P0 | 3 | Phase 4 | deps: US-1.12, US-2.12 | trace: NFR-09, G-16

**Là** chủ sản phẩm, **tôi muốn** có đủ văn bản pháp lý, **để** vận hành hợp pháp và minh bạch với người dùng.

**Tiêu chí nghiệm thu**
1. Trang: Điều khoản sử dụng, Chính sách quyền riêng tư (phù hợp Nghị định 13/2023/NĐ-CP), **Nguồn dữ liệu & giấy phép** (từ US-2.12), Điều khoản vật phẩm ảo (Xu chỉ kiếm bằng cách chơi, không quy đổi ra tiền), Thông báo cookie/đo lường; liên kết ở chân trang và form đăng ký. Khi bật thanh toán sau này sẽ bổ sung Chính sách hoàn tiền.
2. Nội dung do chủ sản phẩm duyệt, **khuyến nghị có tư vấn pháp lý** trước khi ra công chúng (ghi trong checklist launch).
3. Đổi phiên bản điều khoản → yêu cầu đồng ý lại ở lần đăng nhập kế tiếp (`consent.terms_version`).
4. Thông tin liên hệ/hỗ trợ rõ ràng.

---

### US-10.5 · Rà soát bảo mật
> P0 | 5 | Phase 4 | deps: US-6.7, US-1.3 | trace: NFR-05, §7

**Là** chủ sản phẩm, **tôi muốn** được rà soát bảo mật trước khi ra công chúng, **để** giảm rủi ro mất dữ liệu và gian lận Xu.

**Tiêu chí nghiệm thu**
1. Checklist OWASP ASVS cấp 1 cho Auth, phiên, IDOR (user A không đọc/ghi dữ liệu user B — test mọi endpoint `/api/*` nhận id).
2. Kiểm thử thủ công: race điều kiện ví/mua hàng/tặng vật phẩm, giả mạo/lặp `submit-stage`, brute-force login, CSRF, XSS qua tên hiển thị/ghi chú báo lỗi.
3. `npm audit`/Dependabot không còn lỗ hổng High/Critical chưa có kế hoạch; không có secret trong repo/log.
4. Mọi phát hiện Medium trở lên có ticket và được xử lý trước launch (hoặc chấp nhận rủi ro bằng văn bản).

---

### US-10.6 · Bộ test E2E (Playwright)
> P1 | 8 | Phase 4 | deps: US-3.14, US-6.8 | trace: §10

**Là** Dev, **tôi muốn** test E2E các hành trình cốt lõi, **để** phát hiện hồi quy trước khi phát hành.

**Tiêu chí nghiệm thu**
1. Hành trình: đăng ký → onboarding (nhận quà) → bắt đầu bài → 3 chặng → mở rương → XP/Xu/level cập nhật đúng.
2. Hành trình kinh tế: Xu đủ → mua vật phẩm → xuất hiện trong kho → trang bị → hiển thị trên Cú; thiếu Xu/thiếu level → bị từ chối đúng thông báo.
3. Hành trình lên level: nạp XP giả lập vượt ngưỡng → nhận Xu + vật phẩm đúng một lần; chơi tiếp ở level MAX không cấp quà lặp.
4. Hành trình media: video lỗi → fallback ≤ 2 giây; làm sai → từ xuất hiện lại ở bài sau (SRS).
5. Chạy trong CI trên staging/preview; flake rate < 2%; có artifact trace khi fail.

---

### US-10.7 · Kiểm thử tải
> P1 | 3 | Phase 4 | deps: US-4.8, US-6.7 | trace: NFR-10

**Là** chủ sản phẩm, **tôi muốn** biết hệ thống chịu được bao nhiêu người, **để** tự tin mở rộng.

**Tiêu chí nghiệm thu**
1. k6: 1.000 user đồng thời gọi `lessons/start` + `submit-stage`, 50 req/s ổn định 10 phút: p95 < 200 ms, lỗi < 0,5%.
2. 100 yêu cầu mua/giây (gồm cùng user cùng món song song): không sở hữu kép, không số dư âm.
3. Báo cáo nút thắt (index, kết nối Mongo, cold start) và hành động khắc phục.

---

### US-10.8 · Vận hành Beta kín (50–100 người)
> P0 | 3 | Phase 3 | deps: US-9.1 | trace: PRD §3, §4.3

**Là** chủ sản phẩm, **tôi muốn** một quy trình mời và theo dõi beta, **để** thu được học hỏi thật sự.

**Tiêu chí nghiệm thu**
1. Cơ chế mời (mã mời/danh sách email cho phép) và cờ để đóng/mở đăng ký.
2. Lịch theo dõi hằng tuần: xem funnel, top lỗi, phản hồi; ghi lại các quyết định thay đổi (kinh tế/nội dung/UX).
3. Kết thúc beta có biên bản đối chiếu với **gate** PRD §9.3 và danh sách việc phải làm trước Production.
4. Phỏng vấn ≥ 8 người dùng beta (persona Lan/Minh/Hùng) để xác thực giả định PRD §1.4.

---

### US-10.9 · Checklist launch & kế hoạch rollback
> P0 | 2 | Phase 4 | deps: US-10.4, US-10.5, US-0.8, US-2.12 | trace: PRD §9.3

**Là** chủ sản phẩm, **tôi muốn** một checklist phát hành, **để** launch có kiểm soát.

**Tiêu chí nghiệm thu**
1. Checklist: backup/restore đã diễn tập, cảnh báo hoạt động, trang pháp lý + trang nguồn dữ liệu đã rà giấy phép, nội dung ≥ 60 bài đã duyệt, `app_config` production đúng (`payments_enabled=false`), tài khoản admin cuối cùng được tạo, đối soát ví chạy sạch.
2. Kế hoạch rollback: tắt tính năng bằng cờ, quay lại bản trước ≤ 10 phút, quy trình thông báo người dùng.
3. Runbook sự cố: media/clip chết hàng loạt, lệch ví, lỗi tặng vật phẩm, lỗi cấu hình `app_config`.

# EPIC-06 · Ví Xu, Cửa hàng, Kho đồ & Tặng vật phẩm *(thanh toán VietQR để sau)*

**Mục tiêu (hiện tại):** sổ cái **Xu** chính xác tuyệt đối; **định giá** vật phẩm bằng Xu (có `min_level`); **mua** (ACID); **kho đồ** (sở hữu, trang bị, số lượng); **tặng vật phẩm** làm quà (tân thủ, lên level, mốc streak).
**Làm sau (đã đánh dấu `[Làm sau]`, giữ nguyên để không mất thiết kế):** Kim cương, Pro, thanh toán VietQR, đối soát, lịch sử nạp.
**Ưu tiên:** P0 (6.1, 6.7, 6.8, 6.13, 6.14) · **Phase:** 1 (6.1), 2 (6.13, 6.14), 3 (6.7, 6.8), 4 (6.9) · **Màn hình:** 6 (Cửa hàng), 7 (Hồ sơ/Kho đồ) · **Tham chiếu:** FR-07, FR-08, NFR-03, BR-10, BR-11, BR-12, TS §2.5, §2.7

---

---

---

---

---

---

---

---

---

---

---

---

---

---

---

---

---

### US-6.0 · [Làm sau] Đăng ký tài khoản merchant cổng thanh toán
> P1 | 1 | Later | deps: — | trace: R-03, OQ-03, G-16

**Là** chủ sản phẩm, **tôi muốn** hoàn tất thủ tục với PayOS/SePay sớm, **để** không chặn việc tích hợp ở tuần 8.

**Tiêu chí nghiệm thu**
1. Chốt cổng (OQ-03), nộp hồ sơ, nhận tài khoản **sandbox** trước tuần 4 và **production** trước tuần 8.
2. Có tài liệu cổng: cơ chế xác thực webhook, định dạng payload, SLA retry, phí — lưu vào `docs/payment-provider.md`.
3. Xác nhận pháp nhân/tài khoản ngân hàng nhận tiền và nghĩa vụ hóa đơn/thuế (tư vấn kế toán).

---

### US-6.1 · Lõi sổ cái Ví (Xu)
> P0 | 8 | Phase 1 | deps: US-0.2 | trace: FR-07, NFR-03, TS §2.5

**Là** Dev, **tôi muốn** một service ví duy nhất cho mọi biến động Xu, **để** số dư luôn khớp sổ cái.

**Tiêu chí nghiệm thu**
1. API nội bộ `credit(user, amount, type, ref, key)` / `debit(...)` chạy trong transaction: insert `wallet_transactions` (có `balance_after`) **và** cập nhật `users.wallet.coins` cùng lúc. Trường `gems` được **dự trữ** (luôn 0) cho giai đoạn thanh toán.
2. `debit` chỉ thành công khi đủ số dư (điều kiện `$gte` trong cùng update); thiếu → `INSUFFICIENT_FUNDS`, không để số âm.
3. `idempotency_key` unique: gọi trùng trả kết quả cũ (không ghi thêm); test 50 lời gọi song song cùng khóa → đúng 1 bản ghi.
4. Job đối soát: `users.wallet.coins` = tổng `amount` trong sổ cái cho mọi user; báo lệch (chạy trong CI trên dữ liệu test và có thể chạy thủ công/định kỳ trên production).
5. Mọi nơi cộng/trừ Xu (chặng, rương, quà, mua hàng, admin) **chỉ** đi qua service này (test chặn truy cập trực tiếp `$inc` vào `wallet`).
6. `type` ∈ `EARN_STAGE, EARN_CHEST, EARN_LEVELUP, EARN_STREAK_MILESTONE, EARN_WELCOME, REFUND_DUPLICATE_GIFT, SPEND_SHOP, ADMIN_ADJUST`.

---

### US-6.2 · [Làm sau] Danh mục SKU Kim cương & Pro
> P1 | 2 | Later | deps: US-0.7 | trace: PRD §6.3, OQ-04

**Là** chủ sản phẩm, **tôi muốn** bảng giá nằm trong cấu hình, **để** đổi giá không cần deploy.

**Tiêu chí nghiệm thu**
1. `app_config.skus`: `{sku, kind: GEMS|PRO, gems?, pro_days?, vnd}`; validate bằng zod; server **luôn** lấy giá từ config, không nhận giá từ client.
2. UI Cửa hàng hiển thị gói từ config; gói tắt không hiển thị.

---

### US-6.3 · [Làm sau] Tạo đơn VietQR + lớp `PaymentProvider`
> P1 | 5 | Later | deps: US-6.0, US-6.1, US-6.2 | trace: FR-07, TS §6

**Là** người học, **tôi muốn** tạo mã QR để thanh toán, **để** nạp Kim cương/Pro nhanh.

**Tiêu chí nghiệm thu**
1. `POST /api/payments/vietqr/create {sku}` tạo `payment_orders` (`PENDING`, `expires_at=+15’`, `order_code` duy nhất), gọi cổng qua `PaymentProvider.createOrder()` và trả `{order_code, qr, checkout_url, expires_at, vnd_amount}`.
2. Interface `PaymentProvider` (create, verifyWebhook, getOrder) với adapter PayOS và SePay + adapter giả cho test; đổi cổng chỉ cần đổi biến môi trường.
3. Giới hạn: ≤ 5 đơn PENDING/user cùng lúc, ≤ 10 đơn/giờ; vượt → `429`. Đơn PENDING cũ cùng SKU được dùng lại nếu còn hạn.
4. Cờ `payments_enabled` tắt → `FEATURE_DISABLED`.
5. Sự kiện `topup_started`.

---

### US-6.4 · [Làm sau] Webhook thanh toán (chữ ký, idempotent, ACID)
> P1 | 8 | Later | deps: US-6.3 | trace: NFR-03, NFR-05, BR-17

**Là** chủ sản phẩm, **tôi muốn** webhook cộng tiền chính xác một lần, **để** không mất tiền và không cộng thừa.

**Tiêu chí nghiệm thu**
1. Xác thực chữ ký trên **raw body**, so sánh timing-safe; chữ ký sai → `401`, không thay đổi dữ liệu.
2. Luồng đúng TS §6: tìm đơn → kiểm số tiền → transaction cập nhật đơn (`PAID`/`PAID_LATE`) + `wallet_transactions` (`PAY:{provider}:{order_code}`) + cộng Kim cương **hoặc** kích hoạt/gia hạn Pro.
3. Gửi trùng cùng webhook 2 lần (và 20 lần song song) → cộng **đúng một lần**, các lần sau trả `200`.
4. Sai số tiền → đơn `NEEDS_REVIEW`, **không cộng**, cảnh báo admin; đơn không tồn tại → `200` + log; đơn đã hết hạn nhưng đúng tiền → `PAID_LATE` vẫn cộng.
5. Lỗi tạm thời (DB) → trả `5xx` để cổng gửi lại; webhook xử lý ≤ 5 giây (đo p95).
6. Bộ test: trùng, song song, sai tiền, trễ, chữ ký sai, payload thiếu trường, thứ tự lộn xộn.

---

### US-6.5 · [Làm sau] Popup VietQR (UI) và trạng thái thời gian thực
> P1 | 5 | Later | deps: US-6.3, US-3.2 | trace: BR-17

**Là** người học, **tôi muốn** thấy mã QR, đồng hồ đếm ngược và biết ngay khi thanh toán thành công, **để** yên tâm.

**Tiêu chí nghiệm thu**
1. Popup khung cam vàng 3D: ảnh QR, số tiền, nội dung chuyển khoản, đồng hồ 15 phút, nút "Lưu QR".
2. Trạng thái cập nhật bằng polling `GET /api/payments/orders/:code` mỗi 3 giây (dừng khi `PAID`/hết hạn/đóng popup); `PAID` → pháo hoa + cập nhật ví/Pro ngay.
3. Hết hạn → thông báo + nút "Tạo mã mới"; có lưu ý "Đã chuyển tiền nhưng chưa thấy cộng? Liên hệ hỗ trợ kèm mã `order_code`" (do `PAID_LATE`/đối soát).
4. Đóng popup rồi mở lại vẫn thấy đơn còn hiệu lực.

---

### US-6.6 · [Làm sau] Job đối soát đơn thanh toán
> P1 | 5 | Later | deps: US-6.4, US-0.9 | trace: R-09, TS §6

**Là** chủ sản phẩm, **tôi muốn** hệ thống tự phát hiện đơn đã trả mà chưa cộng, **để** không phải xử lý tay.

**Tiêu chí nghiệm thu**
1. `/api/cron/payment-reconcile` (10 phút) lấy đơn `PENDING` đã tạo > 2 phút, hỏi cổng (`getOrder`): đã trả → xử lý như webhook (idempotent); hết hạn và chưa trả → `EXPIRED`.
2. Đơn `NEEDS_REVIEW` > 1 giờ gửi nhắc admin.
3. Báo cáo hằng ngày: số đơn theo trạng thái, tổng VNĐ, số đơn chênh lệch.

---

### US-6.7 · Cửa hàng: giao diện, định giá và API mua
> P0 | 8 | Phase 3 | deps: US-6.1, US-6.13, US-6.14, US-3.6 | trace: FR-08, BR-10, Màn hình 6

**Là** người chơi, **tôi muốn** dùng Xu mua trang phục, khung, thú cưng, **để** cá nhân hóa Cú và hồ sơ.

**Tiêu chí nghiệm thu**
1. `GET /api/shop/items` trả danh mục từ `shop_items`: giá (Xu), `min_level`, loại/slot, độ hiếm, trạng thái `owned/equipped/locked_by_level`, số lượng đang có (món cộng dồn); lọc theo loại.
2. Kệ hàng hiển thị: món **đủ điều kiện** (nút Mua), món **thiếu Xu** (hiện còn thiếu bao nhiêu), món **khóa level** (hiện "Cần Lv N"), món **đã sở hữu** (nút Trang bị).
3. `POST /api/shop/purchase {sku, qty?, idempotency_key}`: **một transaction** kiểm `level ≥ min_level`, trừ Xu (`SPEND_SHOP`) và thêm vào kho (dịch vụ US-6.13); mua lại món trang trí đã có → `ALREADY_OWNED`; thiếu Xu → `INSUFFICIENT_FUNDS`; chưa đủ level → `LEVEL_TOO_LOW`.
4. Mua hai lần cùng `idempotency_key` chỉ trừ Xu một lần; hai request song song cùng món không dẫn tới sở hữu kép hoặc số dư âm (test).
5. Giá luôn lấy từ DB phía server, không nhận giá từ client; tab "Gói Pro & Kim cương" **ẩn** cho đến khi bật `payments_enabled`.
6. Ghi sự kiện `shop_viewed`, `purchase_completed`.

---

### US-6.8 · Kho đồ: xem, trang bị, hiển thị trên Cú/Avatar
> P0 | 5 | Phase 3 | deps: US-6.7, US-3.4 | trace: FR-08, BR-11, Màn hình 7

**Là** người chơi, **tôi muốn** xem mọi vật phẩm mình có (đã mua hoặc được tặng) và mặc cho Cú, **để** khoe thành quả.

**Tiêu chí nghiệm thu**
1. Màn "Kho đồ": danh sách vật phẩm sở hữu nhóm theo slot (trang phục / khung / thú cưng / vật phẩm tiêu hao), hiển thị số lượng với món cộng dồn và nhãn nguồn ("Đã mua" / "Quà lên level" / "Quà tân thủ").
2. `POST /api/inventory/equip {sku}` và `unequip`: mỗi `slot` chỉ một món `is_equipped`; trang bị món mới tự gỡ món cũ cùng slot (một transaction); chỉ trang bị được món mình sở hữu.
3. Trang phục hiển thị ngay trên `MascotOwl`, khung quanh avatar ở Hồ sơ.
4. Kho trống → trạng thái rỗng dẫn tới Cửa hàng.

---

### US-6.9 · Mua & dùng Khiên Streak (bằng Xu)
> P1 | 2 | Phase 4 | deps: US-6.7, US-5.3 | trace: BR-08, BR-10

**Là** người chơi, **tôi muốn** mua Khiên bằng Xu, **để** bảo vệ chuỗi khi bận.

**Tiêu chí nghiệm thu**
1. Khiên là vật phẩm cộng dồn (`SHIELD`) mua qua US-6.7; mua → cộng `freeze_shields` và `user_inventory.quantity` trong cùng transaction trừ Xu theo giá config.
2. Tối đa 5 Khiên cùng lúc; vượt → `INVENTORY_FULL`.
3. Khiên bị trừ tự động theo US-5.3 qua `consumeItem` (không có thao tác "dùng" thủ công).

---

### US-6.10 · [Làm sau] Kích hoạt, gia hạn và hết hạn gói Pro
> P1 | 5 | Later | deps: US-6.4 | trace: BR-17, DEC-06

**Là** người học, **tôi muốn** mua Pro và thấy quyền lợi ngay, **để** dùng Arena không giới hạn.

**Tiêu chí nghiệm thu**
1. Thanh toán thành công SKU Pro → `subscription.plan='PRO'`, `expires_at = max(now, expires_at hiện tại) + pro_days`; mua khi còn hạn = cộng dồn.
2. `isPro(user)` kiểm tra thời hạn ở **server** mỗi request cần quyền (không dựa cờ client); hết hạn → tự quay về miễn phí, giữ nguyên vật phẩm đã mua (món `pro_only` đã sở hữu vẫn dùng).
3. Cấp `pro_monthly_shields` Khiên khi kích hoạt và mỗi 30 ngày hiệu lực (cấp lười khi user mở app, idempotent theo `PROSHIELD:{user}:{period}`).
4. Hiển thị ngày hết hạn ở Hồ sơ; email/thông báo nhắc trước 3 ngày (qua kênh nhắc hiện có, không làm tăng quá 1 thông báo/ngày).
5. Không gia hạn tự động (ghi rõ trên UI).

---

### US-6.11 · [Làm sau] Lịch sử nạp & biên nhận
> P1 | 2 | Later | deps: US-6.4, US-1.8 | trace: Màn hình 8

**Là** người học, **tôi muốn** xem lại các giao dịch nạp, **để** đối chiếu khi cần.

**Tiêu chí nghiệm thu**
1. `GET /api/payments/history` trả đơn của chính user (mã, SKU, VNĐ, trạng thái, thời gian), phân trang.
2. Người khác không xem được (test phân quyền); hiển thị trạng thái `PAID_LATE`/`NEEDS_REVIEW` dễ hiểu.

---

### US-6.12 · [Làm sau] Cảnh báo bất thường giao dịch
> P2 | 3 | Later | deps: US-6.4, US-0.5 | trace: R-09

**Là** chủ sản phẩm, **tôi muốn** được báo khi có hành vi lạ, **để** chặn lạm dụng sớm.

**Tiêu chí nghiệm thu**
1. Cảnh báo khi: một user > N đơn thất bại/giờ, tổng VNĐ bất thường/ngày, nhiều tài khoản chung IP nhận thưởng tân thủ.
2. Ngưỡng cấu hình trong `app_config`.

---

### US-6.13 · Dịch vụ kho đồ & tặng vật phẩm
> P0 | 5 | Phase 2 | deps: US-0.2, US-6.1 | trace: BR-11, BR-12, DEC-16

**Là** Dev, **tôi muốn** một service duy nhất để thêm/bớt vật phẩm trong kho, **để** mua và tặng đều chạy cùng một quy tắc, không bao giờ cấp trùng.

**Tiêu chí nghiệm thu**
1. `grantItem(user, sku, qty, source, key)` chạy trong transaction: ghi `inventory_transactions` (khóa `idempotency_key` unique) **và** upsert `user_inventory` (cộng `quantity` với món cộng dồn); `source` ∈ `PURCHASE, LEVEL_UP, WELCOME, STREAK_MILESTONE, ADMIN, EVENT`.
2. Gọi trùng cùng `key` → trả kết quả cũ, không cấp thêm (test 50 lời gọi song song → đúng 1 lần cấp).
3. Tặng món **không cộng dồn mà người chơi đã có** → không cấp thêm vật phẩm, thay bằng Xu bồi hoàn `price × duplicate_gift_coins_ratio` (mặc định 0,5, không tính vào trần Xu/ngày, ghi `REFUND_DUPLICATE_GIFT`); người chơi được thông báo.
4. Món cộng dồn vượt `max_stack` → cấp đến mức tối đa, phần dư quy ra Xu như mục 3.
5. `consumeItem(user, sku, qty, key)` trừ số lượng (không âm, idempotent) cho Khiên và vật phẩm tiêu hao khác.
6. Bất biến kiểm bằng test: `quantity ≥ 0`; mỗi `(user, sku)` có đúng một bản ghi kho; mỗi `slot` có ≤ 1 món `is_equipped`.

---

### US-6.14 · Danh mục vật phẩm ban đầu & quy tắc định giá
> P0 | 3 | Phase 2 | deps: US-0.2, US-0.7 | trace: BR-10, FR-08, PRD §6

**Là** chủ sản phẩm, **tôi muốn** một danh mục vật phẩm có giá hợp lý ngay từ đầu, **để** vòng "chơi → kiếm Xu → mua đồ" có sức hút.

**Tiêu chí nghiệm thu**
1. Script seed ≥ 20 vật phẩm (trang phục, khung, thú cưng, Khiên) với `price_coins`, `min_level`, `slot`, `rarity`, `stackable/max_stack`, `asset_url` (placeholder được); mặc định theo bảng PRD §6.3.
2. Quy tắc định giá có tài liệu: món thường mua được trong ≈ 1–2 ngày chơi đều (theo trần Xu/ngày), món hiếm ≈ 1–2 tuần; có ≥ 3 món giá ≤ 150 Xu mua được ngay trong ngày đầu.
3. Validator: `sku` duy nhất, giá > 0, `min_level ≤ max_level`; mọi `sku` trong `level_rewards`/`starter_item` có trong danh mục.
4. Bảng mô phỏng (script) cho biết với người chơi trung bình, mất bao nhiêu ngày để mua từng món; dùng để chỉnh giá sau beta.

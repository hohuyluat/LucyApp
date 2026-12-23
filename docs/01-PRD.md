# 01 · PRD — Life-Sim English & TOEIC Web Platform (v3)

| | |
|---|---|
| Phiên bản | **3.0** — chơi vô hạn, Level/Xu/Vật phẩm, nội dung dựng sẵn không AI (xem `05-scope-revision-v3.md`) |
| Ngày | 04/12/2026 |
| Trạng thái | Draft chờ chủ sản phẩm xác nhận DEC-13…17 và OQ ở `05` |
| Liên quan | `02-technical-spec.md`, `03-epics.md`, `stories/`, `04-backlog.md` |

---

## 1. Tổng quan

### 1.1 Vấn đề
Học từ vựng bằng flashcard khô khan, thiếu ngữ cảnh và không tạo thói quen; người học bỏ cuộc sớm.

### 1.2 Giải pháp
Một **trò chơi học tiếng Anh chơi mãi không hết**: mỗi lần chơi là một *bài* 15 từ lấy **ngẫu nhiên** từ kho dựng sẵn (theo vùng đời sống: Văn phòng, Kho vận, Sân bay…), học qua thẻ từ có hình + âm thanh, câu đố tức thì và 4 mini-game. Chơi tốt → nhận **XP** (lên **Level**) và **Xu**; Xu mua **vật phẩm** (trang phục Cú, khung avatar, thú cưng…) cất trong **kho đồ**; lên level hoặc đạt mốc còn được **tặng vật phẩm**. Đạt level tối đa thì giữ mức đó và tiếp tục chơi/kiếm Xu.

### 1.3 Nguyên tắc sản phẩm (bất biến)
1. **Không AI ở bất kỳ đâu** (lúc chạy lẫn lúc dựng nội dung). Nội dung = dữ liệu dựng sẵn từ nguồn có sẵn + luật cố định. Chi phí định kỳ cho nội dung = 0; chi phí chỉ phát sinh khi *làm* (công dựng kho, hạ tầng).
2. **Chơi vô hạn, không reset theo tuần, không khóa theo ngày.** Tiến trình = XP → Level (có trần).
3. **Không có trạng thái "thua"**: sai được giải thích và đưa vào ôn tập.
4. **Server là nguồn sự thật cho điểm và tiền**: server chấm lại đáp án; mọi thay đổi Xu/vật phẩm đi qua sổ cái ACID, idempotent.
5. **Media luôn có đường lùi**: thẻ từ mặc định là hình + audio; video (nếu có) lỗi → quay về thẻ này.
6. **Làm sau, không làm mất thiết kế**: thanh toán/Kim cương/Pro, nhắc học Push/Email, Arena nằm sau cờ tính năng (tắt).

### 1.4 Người dùng mục tiêu (giả định cần xác thực qua beta)
| Persona | Nhu cầu |
|---|---|
| **Lan**, sinh viên cần TOEIC 500+ | Học nhẹ, vui, như chơi game |
| **Minh**, nhân viên văn phòng cần 750+ | Từ vựng công sở, chơi 10–15 phút giữa giờ |
| **Hùng**, cần 850+ | Nội dung đủ khó, nhiều thử thách để leo level |

---

## 2. Mục tiêu & Phi mục tiêu

**Mục tiêu hiện tại**
- G1: Chứng minh **vòng lặp kinh tế**: chơi → XP/Xu → mua/nhận vật phẩm → khoe → muốn chơi tiếp, vận hành đúng và không thể gian lận.
- G2: Người chơi hoàn thành bài (tỉ lệ cao) và quay lại (D1/D7).
- G3: Chi phí vận hành định kỳ ≈ hạ tầng cố định, không có chi phí theo lượt dùng AI.

**Phi mục tiêu (làm sau hoặc không làm)**
Thanh toán VietQR, Kim cương, Pro · nhắc học Push/Email theo giờ · xác minh email · Đấu trường TOEIC · bảng xếp hạng (kể cả toàn thời gian: tùy chọn P2) · giải đấu/reset tuần · lộ trình 180 ngày tuyến tính/khóa theo ngày · AI Roleplay/chấm điểm · app native · quảng cáo · bạn bè/chat · đa ngôn ngữ UI.

---

## 3. Phạm vi theo bản phát hành

| Bản | Nội dung | Điều kiện đạt |
|---|---|---|
| **V0 — Lát cắt kinh tế** (nội bộ) | Auth, kho nội dung 30 bài (từ nguồn mở), chọn bài ngẫu nhiên, thẻ từ + quiz nghĩa, nộp chặng ACID, XP/Xu/Level + quà lên level, Cửa hàng + Kho đồ + Trang bị | 1 người chơi chơi liền nhiều bài, lên level, nhận quà, mua và trang bị vật phẩm; sổ cái luôn khớp; không thể cộng điểm bằng request giả |
| **Beta** | + 4 mini-game, SRS (ôn từ sai), streak/Khiên, zone map, onboarding, hồ sơ, admin duyệt nội dung, analytics + dashboard, PWA | 50–100 người thật; crash-free ≥ 99%; funnel đo được |
| **Release** | + hardening: pháp lý, nguồn dữ liệu/giấy phép, bảo mật, E2E, tải, backup đã diễn tập | Gate §9.3 |
| **Sau** | Thanh toán VietQR + Kim cương + Pro, nhắc học, Arena, bảng xếp hạng, xác minh email, video clip curated | — |

---

## 4. Chỉ số thành công

### 4.1 KPI (định nghĩa đo được — nguồn sự kiện `02-technical-spec.md` §9)
| KPI | Mục tiêu khởi điểm | Định nghĩa |
|---|---|---|
| Tỉ lệ hoàn thành bài | ≥ 60% | `lesson_completed` ÷ `lesson_started` (cùng ngày lịch local) |
| Retention D1 / D7 / D30 | 40 / 20 / 10% | cohort theo `signup_completed`; "quay lại" = có `lesson_started` đúng ngày +1/+7/+30 |
| Bài / người hoạt động / ngày | ≥ 1,5 | số `lesson_completed` ÷ số user có `lesson_started` |
| **Sức khỏe kinh tế** | xem dưới | Xu kiếm vs chi; % user mua ≥ 1 vật phẩm trong 7 ngày đầu (≥ 50%); tỉ lệ chạm trần Xu/ngày (10–40%: thấp = giá quá rẻ/ít chơi, cao = cap quá chặt); ngày trung vị tới vật phẩm đầu tiên (≤ 2) |
| Phân bố level | theo dõi | % user đạt Lv5 / Lv10 / MAX |
| Chi phí AI | **0 đ** | CI chặn mọi dependency/lời gọi AI (US-0.11) |

Các ngưỡng là **giả định khởi điểm**, điều chỉnh sau beta. Mẫu 50–100 người cho khoảng tin cậy rộng: dùng beta để phát hiện lỗi hành vi và mất cân bằng kinh tế hơn là chứng minh con số.

### 4.2 Chỉ số bảo vệ
Tỉ lệ thẻ dùng fallback video (nếu có clip) < 20% · báo lỗi nội dung < 5/1.000 thẻ · lệch ví = 0 (job đối soát) · crash-free ≥ 99% · p95 API < 200 ms.

---

## 5. Quy tắc nghiệp vụ

> Hằng số trong ngoặc là **mặc định lưu ở `app_config`** (không hard-code).

**BR-01 · Phiên chơi & chọn bài ngẫu nhiên.** Mỗi người có tối đa **một phiên `IN_PROGRESS`**; bấm "Chơi" khi còn phiên (< 24 giờ) → tiếp tục phiên đó. Ngược lại server chọn bài **ngẫu nhiên có trọng số** trong các vùng đã mở (hoặc vùng người chơi chọn) và dải độ khó theo level/`toeic_target`: bài chưa chơi × 3; càng lâu chưa chơi càng cao; loại 5 bài gần nhất (tự giảm nếu kho nhỏ). Không bao giờ chọn bài chưa publish; không bao giờ "hết bài" (kho nhỏ thì lặp lại, câu hỏi vẫn khác nhờ seed).

**BR-02 · Cấu trúc một bài.** 3 chặng. Mỗi chặng: (a) 5 thẻ từ (hình/audio mặc định, video nếu có, phụ đề tương tác khi có video, quiz nghĩa 3–4 đáp án, ví dụ); (b) vòng mini-game 5 câu cho 5 từ mới + ≤ 2 từ ôn SRS (tổng ≤ `review_cap_session`=5 từ ôn/bài). Loại câu do engine chọn theo dữ liệu có sẵn, cân bằng trong bài; luôn đủ 5 câu. Có thể thoát giữa chừng và vào lại đúng vị trí.

**BR-03 · Sao & độ chính xác.** Không có điều kiện đạt/trượt. Sao của bài: ≥ 90% → 3★, ≥ 70% → 2★, còn lại 1★. Câu sai: giải thích 1 dòng; cuối vòng có "làm lại câu sai" (luyện tập, **không** thêm thưởng, không ghi SRS).

**BR-04 · Điểm & Xu.**
| Sự kiện | XP | Xu |
|---|---|---|
| Mỗi câu mini-game đúng | 10 (+2 mỗi câu combo ≥ 3, tối đa +10) | 0 |
| Hoàn thành chặng | 20 | 15 |
| Mở rương cuối bài | 30 | 30 (+10 nếu chính xác ≥ 90%) |
| Mốc streak 7 / 30 / 100 ngày | — | 50 / 150 / 500 (một lần mỗi mốc) |
| Quà tân thủ / quà lên level | — | xem BR-06, BR-15 |
Mỗi (session, stage) và rương bài chỉ thưởng **một lần**. **Trần Xu từ học = `daily_coin_cap`=200/ngày lịch (theo múi giờ user)**: phần vượt bị cắt, **XP không bị cắt**. Quà (level, tân thủ, mốc streak) không tính vào trần. XP/bài ước tính ~300 (15–20 câu + thưởng chặng + rương).

**BR-05 · Level & trần level.** `ngưỡng(L) = 100·(L−1)·L/2` XP tích lũy, `max_level = 30` (≈ 43.500 XP ≈ 145 bài, ước tính — khoảng 2–5 tháng chơi đều). Đạt `max_level`: level **giữ nguyên**, `total_xp` vẫn tăng (không sinh level-up), thanh hiển thị "MAX", người chơi vẫn kiếm Xu (trong trần ngày), vẫn duy trì streak. Đổi cấu hình `max_level` không làm ai tụt level.

**BR-06 · Quà lên level.** Mỗi level mới nhận `10·level` Xu; level 5/10/15/20/25/30 tặng thêm vật phẩm (bảng §6.3). Nhảy nhiều level một lần → nhận đủ mọi level đã qua, mỗi level đúng một lần. Level MAX không có quà thêm.

**BR-07 · Vùng học mở khóa theo level.** Mỗi zone có `min_level` (vd Văn phòng Lv1, Kho vận Lv1, Sân bay Lv3, Khách sạn Lv5, Nhà hàng Lv7, Mua sắm Lv9, Sức khỏe Lv12, Phỏng vấn Lv15 — *giá trị đề xuất*). Zone khóa hiển thị "Cần Lv N". Đạt MAX → mở tất cả.

**BR-08 · Streak & Khiên.** Một ngày lịch (múi giờ user) tính streak khi có **≥ 1 bài hoàn thành**. Liên tiếp → +1; cùng ngày → giữ; bỏ k ngày: đủ ≥ k Khiên → trừ k Khiên và streak +1, ngược lại streak = 1. Streak hiển thị là "hiệu lực" (tính lười). Khiên mua bằng **Xu** (giá cấu hình, tối đa 5).

**BR-09 · SRS.** Ladder ôn [1, 3, 7, 14, 30] ngày. Từ vào SRS khi chặng chứa nó được nộp (`level 0`, ôn sau 1 ngày); ôn đúng → lên 1 bậc, sai → về bậc 0. "Từ thuộc" = `mastery_level ≥ 3`.

**BR-10 · Cửa hàng & định giá.** Vật phẩm bán bằng **Xu**; mỗi món có `price_coins`, `min_level`, `slot`, `rarity`, `stackable/max_stack`. Mua = một giao dịch ACID kiểm `level ≥ min_level`, trừ Xu, thêm vào kho. Giá lấy từ server. Mục tiêu cân bằng: món thường ≈ 1–2 ngày chơi đều, món hiếm ≈ 1–2 tuần.

**BR-11 · Kho đồ.** Mỗi `(user, sku)` đúng một bản ghi. Món trang trí sở hữu một lần; món cộng dồn (Khiên) có `quantity` ≤ `max_stack`. Mỗi `slot` (trang phục / khung / thú cưng) chỉ **một món đang trang bị**. Vật phẩm tiêu hao dùng qua `consumeItem` (không âm, idempotent).

**BR-12 · Tặng vật phẩm.** Nguồn tặng: quà tân thủ, lên level, mốc streak, admin, sự kiện. Mọi lần tặng idempotent. Tặng món **không cộng dồn mà người chơi đã có** hoặc vượt `max_stack` → thay bằng Xu bồi hoàn `price × 0,5` (không tính vào trần ngày) và thông báo.

**BR-13 · Media.** Thẻ từ mặc định = hình (emoji/ảnh/thẻ chữ) + audio (file hoặc giọng trình duyệt). Nếu từ có `video_clip` mà video lỗi/chặn/chưa sẵn sàng sau 2 giây → quay về thẻ mặc định. Phụ đề luôn nằm **ngoài** vùng player.

**BR-14 · Nội dung.** Chỉ bài `is_published=true` mới được chọn; chỉ publish khi QA tự động PASS và đã duyệt thủ công. Mỗi mẩu dữ liệu truy được về **nguồn + giấy phép**; thiếu giấy phép → chặn publish. Không dùng AI để tạo nội dung.

**BR-15 · Quà tân thủ.** Hoàn tất onboarding → +50 Xu và 1 vật phẩm khởi đầu (tự trang bị).

**BR-16 · Dữ liệu cá nhân.** Người dùng xuất dữ liệu và xóa tài khoản (ẩn danh hóa; sổ cái giữ với id ẩn danh).

**BR-17 · Tính năng làm sau.** Thanh toán, Kim cương, Pro, Arena, bảng xếp hạng nằm sau cờ `*_enabled` (tắt); trường dữ liệu dự trữ (`wallet.gems`, `subscription`) tồn tại nhưng không có tác dụng.

---

## 6. Kinh tế game (mặc định — chỉnh bằng `app_config`)

### 6.1 Vòng kinh tế
Chơi 1 bài ≈ 75–85 Xu + ~300 XP → trần 200 Xu/ngày (≈ 2,4 bài) → mua vật phẩm (giá 50–1.500 Xu) → trang bị. Lên level → thêm Xu + quà. Đạt đỉnh: vẫn có Xu để mua phần còn lại của danh mục.

### 6.2 Bảng level (trích)
| Level | XP tích lũy | Xu quà | Quà vật phẩm |
|---|---|---|---|
| 2 | 100 | 20 | — |
| 5 | 1.000 | 50 | Khung đồng |
| 10 | 4.500 | 100 | Mũ phi công |
| 15 | 10.500 | 150 | Mèo con |
| 20 | 19.000 | 200 | Khung vàng |
| 25 | 30.000 | 250 | Rùa vàng |
| 30 (MAX) | 43.500 | 300 | Rồng nhỏ + danh hiệu "Huyền thoại" |

### 6.3 Danh mục vật phẩm khởi điểm *(giá & level là đề xuất — chỉnh theo beta)*
| Loại | Vật phẩm (sku) | Giá Xu | `min_level` |
|---|---|---|---|
| Trang phục | Mũ len | 100 | 1 |
| | Kính râm | 250 | 3 |
| | Áo vest công sở | 400 | 5 |
| | Mũ phi công | 450 | 8 |
| | Áo choàng pháp sư | 600 | 12 |
| Khung avatar | Khung đồng | 150 | 2 |
| | Khung bạc | 500 | 6 |
| | Khung vàng | 800 | 10 |
| | Khung phát sáng | 1.200 | 15 |
| Thú cưng | Mèo con | 500 | 4 |
| | Rùa vàng | 900 | 9 |
| | Rồng nhỏ | 1.500 | 16 |
| Tiêu hao | Khiên Streak | 80 (cộng dồn ≤ 5) | 1 |
Vật phẩm khởi đầu (tặng ở onboarding): Mũ len *hoặc* một món miễn phí riêng (`starter_item`). Quà lên level lấy từ bảng §6.2; mọi `sku` phải có trong danh mục (validator US-0.7/6.14).

---

## 7. Yêu cầu chức năng

| Mã | Tính năng | Epic |
|---|---|---|
| FR-01 | Xác thực, Onboarding, Hồ sơ, quyền dữ liệu | EPIC-01 |
| FR-02 | Phiên chơi, chọn bài ngẫu nhiên, luồng chặng | EPIC-03, 07 |
| FR-03 | Thẻ từ hình + audio, video tùy chọn, phụ đề | EPIC-03 |
| FR-04 | Mini-game dựng từ dữ liệu, server chấm lại | EPIC-04 |
| FR-05 | SRS | EPIC-05 |
| FR-07 | Ví Xu (sổ cái ACID) | EPIC-06 |
| FR-08 | Cửa hàng, định giá, kho đồ, trang bị, tặng vật phẩm | EPIC-06 |
| FR-09 | Level & tiến trình có trần, vùng mở khóa theo level | EPIC-07 |
| FR-10 | Admin & vận hành nội dung | EPIC-08 |
| FR-11 | Analytics & KPI | EPIC-09 |
| FR-13 | PWA, trợ năng, pháp lý, hardening | EPIC-10 |
| FR-14 | Nền tảng kỹ thuật, rào chắn không AI | EPIC-00 |
| FR-15 | Kho nội dung dựng sẵn từ nguồn mở, không AI | EPIC-02 |
| *(sau)* FR-06, FR-12, thanh toán | Nhắc học, Arena, VietQR | Later |

---

## 8. Truy vết màn hình ↔ Story ↔ API

Mọi màn hình bắt buộc có trạng thái: loading, lỗi mạng (thử lại), rỗng, offline (US-3.16).

| # | Màn hình | Story chính | API chính |
|---|---|---|---|
| 1 | Onboarding | US-1.6 | `POST /api/me/onboarding` |
| 2 | Bản đồ vùng học | US-3.3, 3.6, 3.7, 7.3 | `GET /api/zones`, `GET /api/me` |
| 3 | Thẻ Thử Thách | US-3.11 → 3.14 | `POST /api/lessons/start`, `POST /api/lessons/submit-stage` |
| 4 | 4 Mini-Game | US-4.1 → 4.8 | `POST /api/lessons/submit-stage` |
| 5 | Tổng kết bài & Rương | US-3.15, 7.4 | `POST /api/lessons/claim-chest` |
| 6 | Cửa hàng | US-6.7, 6.14 | `GET /api/shop/items`, `POST /api/shop/purchase` |
| 7 | Hồ sơ & Kho đồ | US-1.8, 6.8 | `GET /api/me`, `GET /api/inventory`, `POST /api/inventory/equip` |
| — | Admin | US-8.x | `/api/admin/*` |

---

## 9. Rủi ro, giả định, gate

### 9.1 Rủi ro
| ID | Rủi ro | Giảm thiểu |
|---|---|---|
| R-01 | **Độ phủ/chất lượng dữ liệu nguồn mở không đủ** (thiếu nghĩa Việt, ít ví dụ hay, audio không đều) | US-2.3 báo cáo độ phủ sớm (tuần 1–2); bổ sung CSV tay cho phần thiếu; chốt nguồn trước khi dựng nhiều |
| R-02 | **Giấy phép nguồn** (ghi công, chia sẻ tương tự) bị vi phạm | `source.license` bắt buộc, chặn publish, trang ghi công (US-2.12), rà soát trước launch |
| R-03 | Câu hỏi dựng bằng luật kém tự nhiên (đặc biệt `REPLY`, ghi chú ngữ pháp) | Chấp nhận loại câu có độ phủ thấp; `REPLY` tùy chọn; duyệt tay mẻ đầu; nút báo lỗi |
| R-04 | Giọng trình duyệt (`speechSynthesis`) chất lượng không đồng đều | Ưu tiên audio file từ nguồn; cảnh báo nếu `BROWSER` > 40% |
| R-05 | Kinh tế mất cân bằng (Xu quá dễ/khó, mua hết nhanh) | Mọi số liệu trong config; mô phỏng giá (US-6.14); KPI sức khỏe kinh tế; chỉnh sau beta |
| R-06 | Gian lận Xu/XP/vật phẩm | Server chấm lại; thưởng một lần; sổ cái idempotent; trần Xu/ngày; đối soát ví |
| R-07 | Đua request (mua/tặng/nộp chặng) gây số dư âm hoặc cấp trùng | Transaction + điều kiện `$gte` + unique key; test song song bắt buộc |
| R-08 | Phạm vi lớn so với 1 dev | Lát cắt V0 trước; cut line (`03-epics.md` §4) |
| R-09 | Nội dung kho nhỏ → chơi vô hạn bị lặp, nhàm | Chọn có trọng số; câu hỏi biến thể theo seed; mở rộng kho theo lô (US-2.9); đo "số bài lặp" |
| R-10 | Linh vật Cú/asset vật phẩm chưa có người làm | Placeholder; chốt OQ-06 trước tuần 3 |

### 9.2 Giả định
Chủ yếu dùng điện thoại · phần lớn tại Việt Nam nhưng lưu múi giờ từng user · một dev chính có hỗ trợ AI *khi viết code* (không phải trong sản phẩm) · hạ tầng chạy trên gói miễn phí/rẻ (kiểm tra giới hạn và **backup** khi chọn gói).

### 9.3 Gate
**V0 → Beta:** vòng kinh tế chạy đúng trên staging; đối soát ví sạch; test song song mua/tặng/nộp chặng pass.
**Beta → Release:** không còn bug P0/P1 · crash-free ≥ 99% · ≥ 60 bài đã duyệt · mọi dữ liệu publish có nguồn+giấy phép · trang pháp lý + nguồn dữ liệu · backup/restore đã diễn tập · rà soát bảo mật Medium+ đã xử lý · `payments_enabled=false`.

---

## 10. Tiêu chí hoàn thành
Story P0/P1 của bản phát hành đạt DoD (`02-technical-spec.md` §10) · KPI đo được qua dashboard · runbook cho media chết, lệch ví, lỗi tặng vật phẩm · tài liệu vận hành cho curator/admin.

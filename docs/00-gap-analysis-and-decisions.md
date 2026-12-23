# 00 · Phân tích khoảng trống & Nhật ký quyết định

> ⚠️ **Phạm vi đã đổi sang v3** (chơi vô hạn, Level/Xu/Vật phẩm, nội dung dựng sẵn không AI, thanh toán làm sau). Phân tích bên dưới là của đợt trước; xem **§6 (cuối file)** để biết khoảng trống nào còn hiệu lực và `05-scope-revision-v3.md` để biết phạm vi hiện hành.


> Nguồn: `Tai_Lieu_Thiet_Ke_..._LifeSim.docx` (v1) và `..._LifeSim-v2.docx` (v2, bản hợp nhất – **được dùng làm baseline**).
> Mục đích: chỉ ra những gì v2 còn thiếu/mâu thuẫn để có thể viết Epic–Story triển khai được, và ghi lại quyết định mặc định đã áp dụng trong bộ tài liệu này.

## 1. Bộ tài liệu này gồm gì

| File | Nội dung |
|---|---|
| `00-gap-analysis-and-decisions.md` | (file này) Khoảng trống, quyết định, câu hỏi mở |
| `01-PRD.md` | PRD đầy đủ: mục tiêu, persona, phạm vi, quy tắc nghiệp vụ, kinh tế game, KPI, rủi ro, release |
| `02-technical-spec.md` | SRS bổ sung: kiến trúc, data model v3 (15 collection), thuật toán (chọn bài, level, thưởng, SRS, streak), API contract, bảo mật, NFR, analytics, test; thanh toán/nhắc học ở phụ lục (làm sau) |
| `03-epics.md` | 11 Epic (EPIC-00 → EPIC-10), phụ thuộc, phase, cut line |
| `05-scope-revision-v3.md` | **Phạm vi hiện hành (v3)**: cách hiểu yêu cầu, DEC-13…19, phân loại story, chi phí, hệ quả của việc không dùng AI, câu hỏi mở |
| `stories/EPIC-xx.md` | User Story + Acceptance Criteria (Given/When/Then), điểm, phụ thuộc, truy vết |
| `04-backlog.md`, `backlog.csv` | Backlog tổng hợp sinh tự động từ stories (import được vào Jira/Linear/Notion) |

## 2. Thay đổi v1 → v2 (để biết baseline)

| Hạng mục | v1 | v2 |
|---|---|---|
| UI | Không có | Thêm Phần 4: 3D Glossy Casual Game UI, 8 màn hình, CSS, cây component |
| Video | "phim/sitcom/vlog 5–10s", phụ đề "đè lên trên" | Clip 7s, khung thử thách, phụ đề nằm trong khung |
| Schema | Không có `sticker_url` | Thêm `sticker_url`; tag ngữ cảnh đổi "Công sở" → "Công việc" |
| Epic | EPIC-03 = Daily Loop & Media Player | EPIC-03 = 3D Game UI, Roadmap & Challenge Card; EPIC-01 thêm rương tân thủ |
| User Story | Có US-x.y cho 5 Epic | **Chỉ còn Acceptance Criteria trọng tâm, không còn User Story** → đây là khoảng trống lớn nhất |
| Hợp đồng nội dung | "70% người học bỏ cuộc sau 3–5 ngày" | Đã bỏ số liệu không có nguồn (nên giữ bỏ) |

## 3. Khoảng trống / mâu thuẫn tìm thấy (26 mục)

Mức độ: 🔴 chặn triển khai nếu không quyết · 🟠 gây làm lại · 🟡 nên làm rõ.

| ID | Mức | Loại | Vấn đề trong v2 | Cách xử lý trong bộ tài liệu này |
|---|---|---|---|---|
| G-01 | 🔴 | Mâu thuẫn | Luồng 1 chỉ gọi LLM + TTS, nhưng mỗi từ cần **clip YouTube 7s có `start/end` và phụ đề khớp video**. LLM không tìm được clip và không biết lời thoại thật → phụ đề do LLM bịa sẽ sai so với video. | DEC-09; EPIC-08 (Clip Studio, curator nhập phụ đề thật); US-8.4, US-2.3 cấm LLM sinh `subtitle_en` |
| G-02 | 🔴 | Rủi ro pháp lý/ToS | Clip từ phim/sitcom: chủ sở hữu có thể gỡ/chặn nhúng bất kỳ lúc nào. Chính sách YouTube API cấm đặt lớp phủ lên player nhúng. | Fallback Ảnh+Audio là luồng hạng nhất (BR-12); phụ đề đặt **ngoài** khung player (US-3.10); job kiểm tra sức khỏe video (US-8.5); ưu tiên nguồn clip có giấy phép/kênh tự sản xuất (R-02) |
| G-03 | 🔴 | Thiếu | Schema không có dữ liệu cho **Part 1** (audio mô tả + 4 ảnh hành động). Từ trừu tượng (deadline, budget) không có cảnh để vẽ. | `part1_drill` nullable; generator bỏ qua Part 1 khi không đủ dữ liệu (TS §3, US-4.6) |
| G-04 | 🔴 | Mâu thuẫn | FR-04: đáp án nhiễu "cùng từ loại". Với **Part 5 từ loại** thì đáp án nhiễu phải **khác từ loại** (shipment/ship/shipped/shipping), cùng loại làm câu hỏi vô nghĩa. | Quiz nghĩa dùng nhiễu cùng `pos`; Part 5 dùng `word_family` + `part5_distractors` (TS §3.2) |
| G-05 | 🔴 | Thiếu | Không nói **mỗi chặng chơi mini-game nào**, mấy câu, thế nào là "hoàn thành", sao 1–3 sao tính ra sao. | BR-02, BR-03 (PRD §5) |
| G-06 | 🔴 | Thiếu | Không có **kinh tế game**: bao nhiêu Xu mỗi chặng ("+15" mơ hồ), giá vật phẩm, giá gói Kim cương/Pro, quyền lợi Pro cụ thể. | PRD §6 (mặc định chỉnh được qua `app_config`), DEC-05/06 |
| G-07 | 🟠 | Mâu thuẫn | Pro "tắt quảng cáo" nhưng MVP không có quảng cáo. "Đấu trường TOEIC **Full đề**" nhưng nội dung chỉ từ vựng + Part 1/2/5. | Bỏ "tắt quảng cáo" khỏi MVP; định nghĩa lại Arena = đề tổng hợp 20 câu từ kho từ đã học (US-4.9), không hứa dự đoán điểm TOEIC |
| G-08 | 🔴 | Thiếu | **Không có Admin/CMS**: kiểm duyệt `is_published`, sửa nội dung sai, xử lý báo lỗi, quản lý shop, tra cứu giao dịch. | EPIC-08 (mới) |
| G-09 | 🔴 | Thiếu | Schema chỉ 6 collection. Thiếu: đơn thanh toán chờ (`payment_orders`), phiên học/tiến độ chặng, cohort giải đấu, cấu hình kinh tế, token xác thực, sự kiện analytics. Ngoài ra "TTL cho đơn QR hết hạn" sẽ **xóa mất đơn** → không đối soát được tiền chuyển muộn. | 17 collection (TS §2); TTL chỉ purge sau 90 ngày, hết hạn là trạng thái logic |
| G-10 | 🟠 | Rủi ro | Mini-game sinh ở client rồi nộp kết quả → có thể gian lận Xu/XP/bảng xếp hạng. | DEC-08: engine dùng chung, seed lưu server, server **chấm lại** câu trả lời; mỗi (user, day, stage) thưởng đúng 1 lần (US-4.8, US-5.4) |
| G-11 | 🟠 | Thiếu | Bảng xếp hạng có Đồng/Bạc/Vàng, vùng thăng hạng, đếm ngược nhưng không có cohort, job reset tuần, luật lên/xuống hạng. Beta chỉ 50–100 user → giải đấu trống. | EPIC-07; DEC-07 (cohort ≤ 50, gộp khi ít người) |
| G-12 | 🟠 | Rủi ro kỹ thuật | Vercel Hobby chỉ cho cron mỗi ngày 1 lần; yêu cầu 15–30 phút. Web Push trên iOS chỉ hoạt động khi đã "Thêm vào Màn hình chính". Cron chạy chồng → gửi trùng. | DEC-11; US-0.9 (scheduler ngoài), US-1.7 (hướng dẫn iOS), US-5.6 (claim-before-send) |
| G-13 | 🟠 | Thiếu | Quy tắc ngày: múi giờ, bỏ ngày học, "mở sớm bằng Xu", Khiên Streak dùng khi nào, ngày kế tiếp chưa có nội dung. | BR-01, BR-05, BR-07 |
| G-14 | 🟡 | Thiếu | Thu thập `toeic_target` (500/750/850) nhưng không có chỗ nào dùng; chỉ có 1 lộ trình tuyến tính; không có bài test đầu vào. | DEC-01: MVP 1 lộ trình; target chỉ dùng cho độ khó Arena + thông điệp. Track theo trình độ → Post-MVP |
| G-15 | 🟠 | Thiếu | Auth thiếu: xác minh email, quên mật khẩu, xóa tài khoản, chống tạo nhiều tài khoản ăn Xu tân thủ. | US-1.2, 1.5, 1.10, 1.11 |
| G-16 | 🔴 | Thiếu/Pháp lý | Thanh toán: chữ ký webhook **khác nhau theo cổng** (cần đọc tài liệu cổng khi chọn); đơn hết hạn nhưng khách trả muộn; sai số tiền; đối soát; VietQR là trả một lần → **Pro không tự gia hạn**; cần đăng ký merchant (có lead time); điều khoản vật phẩm ảo, hóa đơn, bảo vệ dữ liệu cá nhân (NĐ 13/2023/NĐ-CP). | US-6.0 (bắt đầu tuần 1), 6.4, 6.6, 6.10; US-10.4 |
| G-17 | 🟡 | Mơ hồ | SRS: `ease_factor` có trong schema nhưng thuật toán rút gọn không dùng; "đúng liên tiếp" chưa định nghĩa; từ mới vào SRS lúc nào. | TS §4.3 (ladder 1/3/7/14/30, `ease_factor` giữ chỗ) |
| G-18 | 🟠 | Thiếu | KPI được định nghĩa nhưng **không có đặc tả sự kiện đo**. Ngưỡng D30 = 10% trên mẫu 50–100 người rất nhiễu. | TS §9 (event catalog), EPIC-09; PRD §4 (guardrail + cách đọc kết quả beta) |
| G-19 | 🔴 | Rủi ro kế hoạch | 10 tuần cho 1 dev + Claude Pro, trong khi có việc **không phải code**: tuyển chọn ~450 clip có phụ đề thật (ước tính 40–60 giờ), đăng ký merchant, nguồn ảnh. | `03-epics.md` §4: cut line P0/P1/P2, việc song song, ngưỡng go/no-go |
| G-20 | 🟡 | Mơ hồ | Rương tân thủ +50 Xu gắn với việc bật Web Push → ép quyền thông báo, user từ chối vẫn phải có đường đi. | BR-14: thưởng khi hoàn tất onboarding, bật Push là tùy chọn; fallback Email |
| G-21 | 🟡 | Nhất quán | "Công sở" (v1) vs "Công việc" (v2). | Enum `WORK` / `LIFE`, nhãn hiển thị lấy từ i18n |
| G-22 | 🟠 | Thiếu NFR | Không có: trợ năng (chữ trắng trên nền vàng/cam), `prefers-reduced-motion`, chính sách autoplay âm thanh trên mobile, ma trận trình duyệt, offline/PWA, backup, ngân sách hiệu năng. | NFR-06 → NFR-14 (TS §8), US-10.1–10.3 |
| G-23 | 🟠 | Rủi ro nội dung | LLM có thể sai phiên âm/nghĩa/từ loại; không có danh sách từ gốc (nguồn, bản quyền) và không có bước kiểm duyệt. | US-2.1 (validator ngữ nghĩa), US-2.2 (master list), US-2.8 (review thủ công 30 ngày đầu) |
| G-24 | 🟡 | Kỹ thuật | MongoDB transaction cần replica set — môi trường dev local mặc định không có. | US-0.2 |
| G-25 | 🟡 | Định nghĩa | "Chi phí AI = 0 đồng" cần nói rõ là *runtime*; chi phí seeding (LLM + TTS + ảnh) và hạ tầng cố định vẫn có. | PRD §4 (guardrail), US-2.9 (báo cáo chi phí seeding) |
| G-26 | 🟠 | Thiếu | Không có chiến lược test, CI/CD, môi trường, giám sát, Definition of Ready/Done. | EPIC-00, EPIC-10; TS §10 |

## 4. Quyết định mặc định đã áp dụng (cần chủ sản phẩm xác nhận)

Tất cả đã được viết vào PRD/Stories. Nếu bạn chọn khác, sửa đúng chỗ ghi ở cột cuối.

| ID | Quyết định | Lý do | Ảnh hưởng nếu đổi |
|---|---|---|---|
| DEC-01 | MVP **một lộ trình** 180 ngày cho mọi mục tiêu TOEIC | Nhân 3 nội dung = 3× chi phí seeding | BR-*, US-2.2, schema `daily_lessons.track` |
| DEC-02 | Ngày học = **ngày lịch theo múi giờ user**, 00:00 local; ngày N+1 mở khi sang ngày lịch kế tiếp | Đơn giản, dễ giải thích | BR-01, US-5.5 |
| DEC-03 | Bỏ ngày **không lùi** `current_day`; streak đứt trừ khi còn Khiên (tự dùng) | Giữ động lực, tránh mất tiến độ | BR-05 |
| DEC-04 | 1 ngày = 3 chặng × (5 thẻ từ → 1 vòng mini-game 5 câu + 1–2 từ ôn SRS); không có "thua" | Khớp Daily Loop v2 | BR-02 |
| DEC-05 | Kinh tế game là **số liệu trong `app_config`**, không hard-code | Chỉnh sau beta không cần deploy | US-0.7, PRD §6 |
| DEC-06 | Pro = **gói thời hạn** (30/90/365 ngày), mua một lần, không tự gia hạn; Kim cương là tiền riêng | Phù hợp VietQR | BR-08, US-6.10 |
| DEC-07 | Giải đấu theo **cohort ≤ 50**, reset thứ Hai 00:00 ICT; nếu tier < 10 người thì gộp cohort | Beta ít user | EPIC-07 |
| DEC-08 | Engine mini-game là **package TS dùng chung** client+server, seed lưu server, server chấm lại | Chống gian lận không tốn chi phí AI | US-4.1, 4.8 |
| DEC-09 | Clip video do **curator chọn + nhập phụ đề thật** qua Clip Studio; mục tiêu ≥ 60% từ ngày 1–30 có clip, còn lại dùng thẻ Ảnh+Audio | Khả thi về công sức, vẫn đúng tinh thần | G-01, US-8.4 |
| DEC-10 | Thêm 11 collection, đặt tên xem TS §2 | Xem G-09 | TS §2 |
| DEC-11 | Scheduler **ngoài app** (Cloudflare Workers Cron / GitHub Actions / Vercel Pro) gọi endpoint có Secret Header | Hobby plan không đủ tần suất | US-0.9 |
| DEC-12 | Auth tự xây theo NFR-05 (argon2id, access JWT 15 phút, refresh cookie xoay vòng lưu hash) — chốt lại ở spike tuần 1 nếu muốn dùng Auth.js | Giữ đúng v2 | US-1.3 |

## 5. Câu hỏi mở cần chủ sản phẩm trả lời

| ID | Câu hỏi | Cần trước | Mặc định tạm dùng |
|---|---|---|---|
| OQ-01 | Nguồn clip: kênh nào, hay tự quay/thuê diễn? Chấp nhận tỷ lệ clip chết bao nhiêu? | Tuần 2 | Curator tự chọn, có fallback |
| OQ-02 | Nguồn ảnh sticker/Part 1: AI tạo ảnh (trả phí, nhất quán nhân vật khó) hay mua/thuê vẽ bộ asset? | Tuần 2 | Pipeline có adapter, mặc định nhập ảnh từ thư mục (chưa gọi API ảnh) |
| OQ-03 | Chọn **PayOS hay SePay**? Đã có pháp nhân/tài khoản ngân hàng doanh nghiệp chưa? | **Tuần 1** | PayOS (adapter tách rời) |
| OQ-04 | Giá Pro và gói Kim cương cuối cùng? | Tuần 7 | Bảng đề xuất PRD §6.3 |
| OQ-05 | Hosting: Vercel (cần plan trả phí nếu muốn cron nội bộ) hay VPS/Cloud Run? | Tuần 1 | Vercel + scheduler ngoài |
| OQ-06 | Tên thương hiệu, domain, bộ nhận diện Cú (ai vẽ linh vật, animation)? | Tuần 3 | Placeholder |
| OQ-07 | Danh sách từ gốc 2.700 từ lấy từ đâu (tự biên soạn / nguồn mở có giấy phép)? | Tuần 1 | Tự biên soạn theo chủ đề |
| OQ-08 | Có cần dùng thử **không cần đăng ký** (Ngày 1 dạng khách) để tăng chuyển đổi? | Tuần 5 | Không (P2) |

## 6. Trạng thái các khoảng trống sau điều chỉnh v3

| Trạng thái | Khoảng trống |
|---|---|
| **Còn hiệu lực** | G-05 (quy tắc chặng/sao → PRD BR-02/03) · G-06 (kinh tế → PRD §6) · G-08 (Admin → EPIC-08) · G-10 (chống gian lận → server chấm lại) · G-15 (auth, trừ verify email) · G-17 (SRS) · G-18 (đo KPI) · G-19 (lịch → lát cắt V0, `03-epics.md` §4) · G-22 (NFR) · G-24 · G-26 |
| **Đã đổi hình thức** | G-01/G-02 (video nay là tùy chọn P1; vấn đề chỉ còn khi bật video) · G-03 (Part 1 → "nghe & chọn hình" bằng emoji/ảnh mở) · G-04 (cloze `VOCAB` luôn có, `FORM` khi có `word_family`) · G-09 (15 collection) · G-13 (quy tắc ngày chỉ còn cho streak và trần Xu/ngày) · G-14 (`toeic_target` chỉ chọn dải độ khó) · G-21 (tag ví dụ tùy chọn) · G-23 (nay là chất lượng + **giấy phép** nguồn dữ liệu) · G-25 ("AI = 0" nay nghĩa là không AI ở bất kỳ đâu) |
| **Hết hiệu lực / để sau** | G-07 (Pro, "Full đề" — Arena làm sau) · G-11 (giải đấu — đã bỏ) · G-12 (cron/Push — chưa cần) · G-16 (thanh toán — làm sau) · G-20 (quà tân thủ không còn gắn Push) |

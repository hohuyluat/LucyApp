# 05 · Điều chỉnh phạm vi v3 — Chơi vô hạn, Level/Xu/Vật phẩm, nội dung dựng sẵn không AI

> Cập nhật 04/12/2026 theo yêu cầu: *chỉ cần đảm bảo có cộng điểm, có tính tiền vật phẩm, có kho/tặng vật phẩm; thanh toán làm sau; không chia theo tuần, chơi mãi, tăng level, đạt đỉnh thì giữ mức; dữ liệu bài học và game dựng sẵn hoặc lấy từ nguồn rồi random; không dùng AI, không tốn token định kỳ, chỉ tốn khi làm.*
> Các file `01-PRD.md`, `02-technical-spec.md`, `03-epics.md`, `stories/*`, `04-backlog.md` đã được sửa theo bản này.

## 1. Tôi đã hiểu yêu cầu như thế nào

| Bạn nói | Cách tôi hiểu & áp dụng | Quyết định |
|---|---|---|
| Có cộng điểm | XP (lên level) + Xu (tiền), cộng **ở server** sau khi chấm lại đáp án, ghi sổ cái, không cộng trùng | EPIC-05 (5.4), EPIC-06 (6.1) |
| Có tính tiền vật phẩm | Mỗi vật phẩm có **giá bằng Xu** + `min_level`; mua = giao dịch ACID | DEC-16; US-6.7, 6.14 |
| "Có tạng vật phẩm" | Tôi hiểu là **kho vật phẩm** và/hoặc **tặng vật phẩm**; đã làm **cả hai**: kho đồ (sở hữu, trang bị) + tặng làm quà (tân thủ, lên level, mốc streak) | US-6.8, 6.13, 7.2 — *nếu ý bạn khác, báo tôi để chỉnh* |
| Thanh toán làm sau | Toàn bộ VietQR/Kim cương/Pro chuyển sang `Later`; ví chỉ có Xu, trường `gems` dự trữ; thiết kế giữ ở TS §6 | EPIC-06 `[Làm sau]` |
| Không chia theo tuần, chơi mãi | **Bỏ giải đấu tuần**; bỏ lộ trình 180 ngày và khóa theo ngày; mỗi lần bấm "Chơi" là một bài ngẫu nhiên | DEC-13; EPIC-07 mới |
| Tăng level, tăng điểm, đến đỉnh thì duy trì | Level 1…30 theo XP; ở MAX level giữ nguyên, XP vẫn tăng, vẫn kiếm Xu (trong trần ngày), vẫn streak | US-7.1, 7.4 |
| Dữ liệu dựng sẵn / lấy từ nguồn, random | Kho bài dựng **một lần** từ nguồn mở + luật; runtime chọn ngẫu nhiên có trọng số, câu hỏi biến thể theo seed | DEC-14, 15; EPIC-02 mới |
| Không dùng AI, không tốn token hàng tuần | **Không AI ở đâu cả** (kể cả lúc dựng); CI chặn dependency/lời gọi AI | DEC-17; US-0.11 |

## 2. Quyết định mới (DEC-13…17)

| ID | Quyết định | Lý do | Nếu đổi |
|---|---|---|---|
| DEC-13 | **Chơi vô hạn:** không ngày/tuần; tiến trình = XP→Level, `max_level=30` (≈ 145 bài, ước tính); đạt đỉnh giữ mức | Đúng yêu cầu; có mục tiêu dài hạn mà không cần nội dung mới liên tục | `levels` trong `app_config` |
| DEC-14 | **Vùng học (zone) mở theo level**; bài chọn ngẫu nhiên có trọng số (chưa chơi ×3, lâu chưa chơi cao hơn, loại 5 bài gần nhất) | Giữ bản đồ 3D mà không cần ngày; tạo cảm giác tiến triển | US-7.3 |
| DEC-15 | **Câu hỏi dựng bằng luật** từ dữ liệu nguồn (cloze, ghi chú ngữ pháp theo mẫu, mẫu câu hỏi viết tay); loại thiếu dữ liệu tự bỏ | Không AI nhưng vẫn có 4 loại game | US-2.11 |
| DEC-16 | **Mọi thay đổi Xu và vật phẩm đi qua 2 sổ cái idempotent** (`wallet_transactions`, `inventory_transactions`); tặng trùng → bồi hoàn Xu | Không cấp trùng, không số âm | US-6.1, 6.13 |
| DEC-17 | **Không AI tuyệt đối** (runtime + dựng nội dung); chi phí chỉ là công dựng + hạ tầng | Yêu cầu của bạn | US-0.11 |
| DEC-18 | **Trần Xu/ngày = 200** (XP không giới hạn); quà không tính vào trần | Chơi vô hạn mà giá vật phẩm vẫn có ý nghĩa | US-7.5 |
| DEC-19 | Video YouTube **tùy chọn** (P1): thẻ **hình + audio là mặc định** | Không có clip thì vẫn đủ chơi; bỏ khoản công 40–60 giờ tuyển clip khỏi đường găng | EPIC-08 (8.4) |

Trạng thái các quyết định cũ: **DEC-03** (bỏ ngày không lùi), **DEC-07** (giải đấu), **DEC-11** (scheduler) hết hiệu lực/để sau; **DEC-02** chỉ còn dùng cho streak và trần Xu/ngày; **DEC-06** (Pro) làm sau; **DEC-01** đổi thành "một kho dùng chung, độ khó theo level và `toeic_target`"; **DEC-09** đổi thành DEC-19; còn lại giữ.

## 3. Phân loại các story cũ

| Nhóm | Story |
|---|---|
| **Bỏ hẳn** | US-3.8 (mở khóa ngày, mở sớm), US-5.5 (hoàn thành ngày/mở khóa), toàn bộ EPIC-07 cũ (cohort, rollover tuần, API/UI giải đấu, thưởng tuần) |
| **Làm sau** (`Later`, 18 story, 73đ) | US-0.9 scheduler · 1.2 verify email · 1.7 Web Push · 4.9 Arena · 5.6 nhắc học · 5.8 mẫu nhắc · 5.9 ôn nhanh · 6.0, 6.2–6.6, 6.10–6.12 thanh toán/Pro/Kim cương · 7.6 bảng xếp hạng · 8.5 video health |
| **Viết lại** | EPIC-02 (toàn bộ) · EPIC-07 (toàn bộ) · US-0.5, 0.7, 1.5, 1.6, 1.8, 1.9, 3.3, 3.6, 3.7, 3.11, 3.13–3.15, 4.1, 4.3, 4.4, 4.6, 4.8, 5.2–5.4, 5.7, 6.1, 6.7, 6.8, 6.9, 8.2, 8.3, 8.8, 9.2–9.4, 10.1, 10.4–10.7, 10.9 |
| **Đổi ưu tiên/phase** | US-3.9, 3.10 (video → P1, Phase 3) · US-8.4 Clip Studio (→ P1) · US-0.8 backup (→ P0) |
| **Mới** | US-0.11 rào chắn không AI · US-2.11 dựng câu hỏi bằng luật · US-2.12 sổ giấy phép · US-6.13 dịch vụ kho/tặng vật phẩm · US-6.14 danh mục & giá · US-7.1…7.5 (Level, quà, zone+chọn bài, UI level, trần Xu) |
| **Giữ nguyên** | Phần còn lại (auth, engine, SRS, streak, UI cơ sở, hardening…) |

## 4. Mô hình chi phí

| Khoản | Khi nào tốn | Ghi chú |
|---|---|---|
| Token AI | **Không bao giờ** (CI chặn) | Công cụ AI dùng để *viết code* (như Claude Code) nằm ngoài sản phẩm |
| Dựng kho nội dung | **Một lần mỗi lô bài** | Công: biên soạn CSV, kiểm độ phủ, duyệt tay; không có phí API trả theo lượt |
| Hạ tầng định kỳ | Hằng tháng | Hosting + MongoDB + R2; **kiểm tra giới hạn gói miễn phí và có backup hay không** khi chọn (nhiều gói miễn phí không có backup — NFR-08) |
| Giọng đọc | 0 | File audio từ nguồn mở; thiếu thì giọng trình duyệt |

## 5. Hệ quả cần biết khi không dùng AI (nói thẳng)

1. **Nghĩa tiếng Việt và câu ví dụ là điểm yếu nhất.** Nguồn mở Anh–Việt có thể thiếu hoặc không sát chủ đề TOEIC/công sở; nhiều khả năng bạn phải **biên soạn tay phần nghĩa Việt** cho ~450 từ đầu. Đây là khoản công lớn nhất của dự án và là lý do US-2.3 phải báo cáo độ phủ ngay tuần 1–2.
2. **Câu ví dụ từ kho mở thiên về đời sống chung**, ít câu công sở "chuẩn TOEIC". Vùng Văn phòng/Kho vận có thể mỏng → có thể phải viết thêm câu tay hoặc đổi tên vùng cho khớp nội dung thực có.
3. **Kiểu Part 2 (`REPLY`) sẽ chỉ phủ phần nhỏ từ vựng** vì chỉ dựng từ mẫu viết tay; **ghi chú ngữ pháp** chỉ đúng với mẫu luật nhận diện được (còn lại là ghi chú chung theo loại từ). Engine đã thiết kế để loại câu thiếu dữ liệu tự bỏ, game vẫn chạy.
4. **Chất lượng audio không đồng đều** nếu nhiều từ phải dùng giọng trình duyệt (cảnh báo khi > 40%).
5. **Kho hữu hạn + chơi vô hạn → sẽ lặp.** Giảm nhàm bằng chọn có trọng số và câu hỏi khác nhau theo seed, nhưng muốn bớt lặp thật sự thì phải mở rộng kho theo lô (US-2.9).
6. **Giấy phép nguồn:** tôi nêu tên nguồn ứng viên (Tatoeba, từ điển mở dựa trên Wiktionary, OpenMoji/Wikimedia…) từ hiểu biết chung, **chưa kiểm chứng giấy phép/độ phủ hiện hành** — cần kiểm trước khi chốt (US-2.2/2.12).

## 6. Câu hỏi mở mới

| ID | Câu hỏi | Cần trước | Mặc định tạm dùng |
|---|---|---|---|
| OQ-09 | Nguồn **nghĩa tiếng Việt** (và danh sách từ) lấy từ đâu — tự biên soạn, hay có nguồn mở/giấy phép bạn đã biết? | Tuần 1 | Tự biên soạn CSV |
| OQ-10 | Ý "tạng vật phẩm" có đúng là *kho + tặng* không? Cần thêm tính năng như *tặng cho người chơi khác*, *bán lại vật phẩm*? | Trước V0 | Kho + tặng từ hệ thống (không có giao dịch giữa người chơi) |
| OQ-11 | Level tối đa 30 và trần 200 Xu/ngày có hợp lý? Có muốn "prestige" sau khi MAX (đặt lại để lấy huy hiệu)? | Sau beta | MAX 30, không prestige, cap 200 |
| OQ-12 | Có giữ **streak/Khiên** trong phạm vi hiện tại? (đã giữ vì rẻ; có thể cắt) | Trước Phase 2 | Giữ (US-5.3 P0) |
| OQ-13 | Vẫn cần **đặt lại mật khẩu** qua email (cần dịch vụ email)? | Trước Beta | Có (US-1.5 P1) |
| *(giữ)* | OQ-02 nguồn ảnh → nay là emoji/ảnh mở; OQ-06 asset Cú/vật phẩm; OQ-05 hosting (chọn gói có backup) | | |

Ngoài ra tôi thấy file `TOEIC_750_Ke_Hoach_20_Ngay.docx` trong thư mục Downloads của bạn nhưng **chưa đọc** (bạn không nhắc tới). Nếu đó là nguồn từ vựng bạn muốn dùng làm danh sách từ gốc (US-2.2), cho tôi biết để tôi phân tích cấu trúc và độ phủ.

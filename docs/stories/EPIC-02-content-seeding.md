# EPIC-02 · Kho nội dung dựng sẵn (Content Build Pipeline — **không dùng AI**)

**Mục tiêu:** dựng **một lần, ngoài production** một kho bài học + dữ liệu game từ **nguồn có sẵn** (danh sách từ biên soạn, từ điển mở, kho câu ví dụ mở, ảnh/emoji mở) và **luật cố định**. Runtime chỉ *đọc và chọn ngẫu nhiên*; không có lời gọi AI/TTS-trả-phí/ảnh-AI ở bất kỳ đâu → chi phí định kỳ cho nội dung = 0.
**Ưu tiên:** P0 · **Phase:** 1–2 (mẻ đầu 30 bài) → 4 (mở rộng) · **Tham chiếu:** NFR-02, DEC-13…DEC-17, `02-technical-spec.md` §3

> **Nguyên tắc nguồn dữ liệu.** Mỗi trường dữ liệu phải truy được về *nguồn + giấy phép*. Nguồn ứng viên (cần **kiểm tra giấy phép và độ phủ thực tế trước khi chốt**, tôi chưa kiểm chứng): kho câu ví dụ Tatoeba (có bản dịch Anh–Việt, giấy phép dạng CC BY), từ điển mở dựa trên Wiktionary (phiên âm, loại từ, audio), ảnh/emoji mở (OpenMoji/Noto Emoji, Wikimedia Commons, Pexels/Unsplash qua API). Nghĩa tiếng Việt: từ file CSV do bạn biên soạn hoặc từ điển Anh–Việt mở có giấy phép.
> **Không có AI:** CI chặn mọi dependency/lời gọi AI trong repo (US-0.11), kể cả script build.

---

### US-2.1 · Schema nội dung v3 và validator ngữ nghĩa
> P0 | 5 | Phase 1 | deps: US-0.4 | trace: TS §3, G-03, G-04

**Là** Admin, **tôi muốn** schema chặt và bộ kiểm tra ngữ nghĩa, **để** dữ liệu sai bị chặn trước khi tới người học.

**Tiêu chí nghiệm thu**
1. Zod schema `Lesson`/`Word` đúng `02-technical-spec.md` §3 (gồm `audio{source,license,tts}`, `image{kind}`, `examples[]` có `source`, `drills.cloze`, `drills.reply?`, `word_family?`, `distractor_ids`, `video_clip?`).
2. Validator thực thi mọi quy tắc §3.3 và trả danh sách lỗi/cảnh báo có `lesson_id`, `word_id`, `rule`.
3. Có fixture 3 bài hợp lệ + ≥ 12 ca không hợp lệ (mỗi quy tắc một ca), test tự động.
4. Các trường tùy chọn (`video_clip`, `drills.reply`, `word_family`, ảnh = NONE) được chấp nhận — nội dung thiếu phần nào thì game tự bỏ loại câu đó (không lỗi).

---

### US-2.2 · Danh sách từ gốc, vùng (zone) và độ khó từ CSV
> P0 | 3 | Phase 1 | deps: US-0.1 | trace: OQ-07, DEC-14

**Là** Admin, **tôi muốn** nhập danh sách từ + vùng + độ khó từ CSV, **để** tôi kiểm soát nội dung đầu vào thay vì để máy tự chọn.

**Tiêu chí nghiệm thu**
1. CSV: `word, pos, meaning_vi, zone, difficulty(1–5), visual_hint(emoji hoặc rỗng), family_noun/verb/adj/adv (tùy chọn)`; import báo lỗi từng dòng và từ trùng toàn cục.
2. Danh sách `zone` (vd OFFICE, LOGISTICS, AIRPORT, HOTEL, RESTAURANT, SHOPPING, HEALTH, INTERVIEW) khai báo ở một file; mỗi zone có ≥ 45 từ (đủ 3 bài) cho mẻ đầu.
3. Ghi lại nguồn và giấy phép của danh sách từ + nghĩa Việt trong `docs/content-sources.md`.
4. Từ có `visual_hint` được gắn cờ `visualizable`.

---

### US-2.3 · Nhập dữ liệu từ nguồn mở (từ điển, câu ví dụ)
> P0 | 8 | Phase 1 | deps: US-2.1, US-2.2, US-0.11 | trace: NFR-02, G-23

**Là** Admin, **tôi muốn** script lấy phiên âm, nghĩa tiếng Anh, câu ví dụ Anh–Việt từ nguồn mở, **để** có dữ liệu thật mà không cần AI.

**Tiêu chí nghiệm thu**
1. Có connector cho ≥ 1 nguồn từ điển và ≥ 1 kho câu ví dụ (dump tải về hoặc API), qua interface `SourceAdapter`; cache toàn bộ phản hồi xuống đĩa (chạy lại không gọi mạng), giới hạn tốc độ, resume được.
2. Với mỗi từ: chọn ≥ 2 câu ví dụ có bản dịch Việt, độ dài 4–12 từ, **chứa đúng từ mục tiêu hoặc biến cách** (khớp bằng bảng biến cách/lemma luật, không AI); ưu tiên câu ngắn nhất, loại câu có từ cấm/nội dung nhạy cảm (danh sách chặn cấu hình được).
3. Mỗi câu/phiên âm/audio-URL lưu kèm `source {type, id, license, attribution}`.
4. Từ không đủ dữ liệu → vào danh sách "thiếu" (kèm lý do) để biên soạn tay; **không** tự bịa.
5. Chạy với 450 từ đầu ra báo cáo độ phủ (% từ có phiên âm, ≥ 2 ví dụ, audio) để quyết định có cần bổ sung nguồn.

---

### US-2.4 · Audio: lấy từ nguồn có giấy phép, dự phòng giọng đọc trình duyệt
> P0 | 5 | Phase 1 | deps: US-2.3 | trace: NFR-01, NFR-02

**Là** người học, **tôi muốn** nghe phát âm mọi từ, **để** học đúng giọng mà chủ sản phẩm không trả phí TTS.

**Tiêu chí nghiệm thu**
1. Audio từ/câu ví dụ lấy từ nguồn có giấy phép (file audio đi kèm từ điển/kho câu), tải về, chuẩn hóa định dạng (mp3, mono), đẩy lên R2 với tên theo hash nội dung (idempotent), `Cache-Control` dài hạn.
2. Từ/câu **không có audio** → `audio.tts = 'BROWSER'`: runtime dùng `speechSynthesis` của trình duyệt (miễn phí, chất lượng tùy thiết bị); không gọi dịch vụ ngoài.
3. Báo cáo tỉ lệ `FILE` vs `BROWSER`; cảnh báo nếu `BROWSER` > 40% (chất lượng không đồng đều).
4. Mỗi file ≤ 100 KB (từ) / ≤ 300 KB (câu).

---

### US-2.5 · Hình minh họa: emoji/icon/ảnh mở
> P0 | 5 | Phase 2 | deps: US-2.3 | trace: G-03, OQ-02

**Là** người học, **tôi muốn** thấy hình minh họa vui mắt cho từ cụ thể, **để** nhớ nhanh hơn.

**Tiêu chí nghiệm thu**
1. Interface `ImageSource` với adapter: `EMOJI` (bộ emoji/icon mở theo `visual_hint`), `PHOTO` (Wikimedia/Pexels/Unsplash qua API lúc build, có `attribution`), `NONE`.
2. Ảnh tối ưu `.webp` (≤ 80 KB) lên R2; từ trừu tượng không có hình → `kind='NONE'`, UI dùng thẻ chữ có màu theo `pos` (không bịa hình).
3. Mỗi ảnh lưu `source.license/attribution`; ảnh không rõ giấy phép bị từ chối.
4. Báo cáo % từ có hình (`EMOJI|PHOTO`); đây là tiền đề cho game "Nghe – chọn hình" (US-4.6).

---

### US-2.6 · Gom thành bài 15 từ, ghi MongoDB, `word_bank`, nhiễu tính sẵn
> P0 | 5 | Phase 1 | deps: US-2.1, US-2.11, US-0.2 | trace: TS §2, §3

**Là** Admin, **tôi muốn** từ được gom thành bài rồi ghi idempotent vào DB, **để** chạy lại không sinh trùng.

**Tiêu chí nghiệm thu**
1. Thuật toán gom xác định: nhóm theo `zone` + `difficulty`, mỗi bài đúng 15 từ, trộn loại từ hợp lý (≥ 3 loại `pos` nếu có), `lesson_id` ổn định (`L001…`); từ lẻ dư được báo cáo.
2. Upsert `lessons` theo `lesson_id` và `word_bank` theo `word_id`; mặc định `is_published=false`.
3. Tính sẵn `distractor_ids` (≥ 6, cùng `pos`, ưu tiên cùng zone) lưu trong `word_bank`.
4. Ghi đè bài **đã publish** cần `--force` + log; không đổi `word_id` đã có tiến độ người dùng.
5. Chạy hai lần liên tiếp cho kết quả DB giống hệt.

---

### US-2.7 · Kiểm tra tự động và báo cáo QA
> P0 | 5 | Phase 1 | deps: US-2.1, US-2.4, US-2.6 | trace: G-23, BR-14

**Là** Admin, **tôi muốn** một báo cáo cho từng bài, **để** biết bài nào đủ điều kiện publish.

**Tiêu chí nghiệm thu**
1. Mỗi bài: validator §3.3 + HEAD mọi URL media (200, content-type đúng) + kiểm tra mỗi từ có đủ ví dụ/audio/giấy phép.
2. Báo cáo HTML/JSON: PASS / WARN / FAIL theo bài và theo từ.
3. Bài FAIL không thể `is_published=true` (CLI lẫn Admin).
4. Chạy được trong CI theo lịch để bắt link chết.

---

### US-2.8 · Mốc nội dung: 30 bài đầu (450 từ) đã duyệt
> P0 | 5 | Phase 2 | deps: US-2.3, US-2.4, US-2.5, US-2.7, US-2.11 | trace: R-01, R-07

**Là** chủ sản phẩm, **tôi muốn** 30 bài đã được người duyệt, **để** Alpha/Beta không dùng dữ liệu sai.

**Tiêu chí nghiệm thu**
1. 30 bài (≥ 3 zone) đạt PASS ở US-2.7 và `curation.status='REVIEWED'` có `reviewed_by`.
2. Duyệt tay kiểm: nghĩa Việt, từ loại, câu ví dụ tự nhiên, câu cloze chỉ có **một** đáp án đúng, ảnh phù hợp.
3. Ghi số giờ thực tế bỏ ra để ước lượng cho các lô sau.
4. Clip YouTube **không bắt buộc** cho mốc này (US-8.4 là P1).

---

### US-2.9 · Mở rộng kho bài theo lô
> P1 | 3 | Phase 4 | deps: US-2.8 | trace: G1

**Là** chủ sản phẩm, **tôi muốn** thêm bài theo lô, **để** người chơi có nhiều nội dung hơn mà chi phí định kỳ vẫn bằng 0.

**Tiêu chí nghiệm thu**
1. Quy trình lặp lại cho lô 30 bài: CSV → nhập nguồn → audio → hình → drills → gom → QA → duyệt → publish.
2. Mỗi lô có báo cáo giờ công và độ phủ dữ liệu.
3. Chỉ thêm bài **không** làm đổi `word_id` hay bài cũ của người đang chơi.

---

### US-2.10 · Publish / Unpublish theo bài
> P0 | 2 | Phase 1 | deps: US-2.7 | trace: BR-14

**Là** Admin, **tôi muốn** bật/tắt từng bài, **để** gỡ nhanh khi có lỗi.

**Tiêu chí nghiệm thu**
1. CLI `content:publish --lesson L012` / `--unpublish` kiểm điều kiện US-2.7 trước khi publish.
2. Unpublish bài đang có người chơi dở: phiên đang chạy hoàn tất bình thường (dữ liệu đã chốt trong `lesson_session`); bộ chọn bài không chọn bài đã unpublish nữa.
3. Mọi thao tác ghi `admin_audit_logs`.

---

### US-2.11 · Dựng câu hỏi bằng luật (rule-based, không AI)
> P0 | 8 | Phase 1 | deps: US-2.3 | trace: G-04, DEC-15

**Là** Dev, **tôi muốn** các câu hỏi game được dựng từ dữ liệu có sẵn bằng luật xác định, **để** không phải sinh bằng AI.

**Tiêu chí nghiệm thu**
1. **Cloze (kiểu Part 5)**: lấy câu ví dụ, che từ mục tiêu (kể cả biến cách) bằng `_____` đúng một chỗ; 3 nhiễu theo 2 chế độ: `VOCAB` (cùng `pos`, từ `distractor_ids`) luôn khả dụng; `FORM` (khác dạng từ trong `word_family`) chỉ khi `word_family` đủ ≥ 3 dạng khác nhau.
2. **Ghi chú ngữ pháp** bằng mẫu luật theo ngữ cảnh quanh chỗ trống (vd sau mạo từ `the/a` → Danh từ; sau `to` → Động từ nguyên mẫu; trước danh từ → Tính từ; sau động từ → Trạng từ); không khớp mẫu nào → ghi chú chung theo `pos`. Bộ mẫu ≥ 12 luật có test.
3. **Reply (kiểu Part 2)** chỉ cho từ có mẫu phù hợp: thư viện ≥ 40 mẫu câu hỏi viết tay (Wh-/Yes-No, gắn loại từ) kèm kho câu đáp theo từng kiểu; đáp án nhiễu lấy từ kiểu **khác**; từ không có mẫu → không có `drills.reply`.
4. **Blocks** đủ điều kiện nếu có ví dụ 4–12 token.
5. Mọi drill truy được về `example_id` nguồn; validator §3.3 PASS; toàn bộ chạy bằng luật + dữ liệu, test đơn vị ≥ 90% dòng, **không có lời gọi mạng AI**.
6. Báo cáo: số từ có từng loại drill (để biết game nào sẽ xuất hiện nhiều/ít).

---

### US-2.12 · Sổ giấy phép & trang ghi công nguồn dữ liệu
> P0 | 2 | Phase 4 | deps: US-2.7 | trace: G-23, NFR-09

**Là** chủ sản phẩm, **tôi muốn** ghi công và tuân thủ giấy phép của nguồn dữ liệu, **để** sử dụng hợp pháp.

**Tiêu chí nghiệm thu**
1. Script xuất `docs/content-sources.md` + trang "Nguồn dữ liệu" trong app, liệt kê nguồn, giấy phép, yêu cầu ghi công (tổng hợp từ `source` của dữ liệu thực tế đã publish).
2. Dữ liệu thiếu giấy phép bị chặn publish (US-2.7).
3. Có checklist rà soát giấy phép trước launch (điều kiện ở US-10.9).

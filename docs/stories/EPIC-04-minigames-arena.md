# EPIC-04 · Data-Driven Mini-Games

**Mục tiêu:** 4 khuôn mẫu mini-game tự dựng màn từ dữ liệu có sẵn bằng engine dùng chung client/server (xác định theo seed), server chấm lại để Xu/XP không bị gian lận. Đấu trường TOEIC (Arena) để **làm sau**.
**Ưu tiên:** P0 · **Phase:** 1 (4.1), 2 (4.7, 4.8), 3 (4.2–4.6) · **Màn hình:** 4 · **Tham chiếu:** FR-04, DEC-08, DEC-15, G-10, TS §4.1–4.2

> Tên hiển thị giữ phong cách TOEIC (Part 1/2/5) nhưng **dữ liệu dựng bằng luật, không AI** (EPIC-02). Loại câu nào thiếu dữ liệu thì tự không xuất hiện.

---

---

---

---

---

---

---

### US-4.1 · Engine lõi: PRNG có seed, kế hoạch câu hỏi, sinh nhiễu
> P0 | 8 | Phase 1 | deps: US-0.4, US-2.1 | trace: FR-04, DEC-08, TS §4.1

**Là** Dev, **tôi muốn** một engine thuần TS xác định (deterministic), **để** client và server sinh/chấm cùng một đề.

**Tiêu chí nghiệm thu**
1. `buildStagePlan(lesson, reviewWords, seed, stageIdx, config)` trả danh sách câu có `qid` ổn định; cùng input → cùng output (test snapshot, ≥ 1.000 seed ngẫu nhiên không có ngoại lệ).
2. Loại câu: `CLOZE` (có `drills.cloze`), `AUDIO_PICK` (từ có hình `image.kind≠NONE` và ≥ 3 hình nhiễu), `REPLY` (có `drills.reply`), `BLOCKS` (có ví dụ 4–12 token); chọn loại ít dùng nhất trong bài, hòa → xoay vòng `[REPLY, CLOZE, AUDIO_PICK, BLOCKS]` theo `stageIdx`.
3. Từ không đủ dữ liệu cho loại nào thì **không** bị gán loại đó; từ không đủ cho loại nào cả → dùng câu `MEANING` (chọn nghĩa) — **mỗi vòng luôn đủ 5 câu**, không lỗi.
4. Nhiễu: quiz nghĩa cùng `pos` từ `distractor_ids`; `CLOZE` theo `options.kind` (`VOCAB`/`FORM`); `REPLY` dùng `distractors` của mẫu; `AUDIO_PICK` dùng hình của từ khác; không trùng đáp án và không trùng nhau.
5. `tokenizeSentence` + `shuffleTokens` cho BLOCKS: 4–12 token, không trùng thứ tự gốc.
6. Trộn từ ôn: tối đa `review_cap_session` từ/bài, ≤ 2/chặng, không trùng từ của bài này.
7. Chạy ở Node và trình duyệt; coverage ≥ 95%; không import DOM/Node API.

---

### US-4.2 · `GameShell`, `FeedbackPopup`, combo, kết quả vòng
> P0 | 5 | Phase 3 | deps: US-4.1, US-3.2, US-3.3, US-3.4 | trace: FR-04, BR-03, Màn hình 4

**Là** người học, **tôi muốn** vòng chơi có khung thống nhất, phản hồi tức thì và combo, **để** thấy vui và rõ kết quả.

**Tiêu chí nghiệm thu**
1. `GameShell` giữ nền xanh + HUD lửa; hiển thị tiến độ câu (n/5…); chuyển câu mượt; nhận `Question` và render đúng khuôn theo `type`.
2. Đúng: SFX + Cú `cheer`/`cool` (combo ≥ 3); Sai: khung đỏ rung nhẹ + `FeedbackPopup` giải thích **1 dòng** (`grammar_note` hoặc nghĩa) + nút "Tiếp".
3. Điểm combo tính bằng engine (không tính ở UI) theo `app_config`.
4. Cuối vòng: tóm tắt số đúng/sai, nút "Làm lại câu sai" (luyện tập 0 thưởng, không ghi SRS), nút tiếp tục.
5. Lottie pháo hoa khi đạt 5/5; tải lười.

---

### US-4.3 · Phản xạ 5 giây — kiểu Part 2 (`Part2BombReflex`)
> P0 | 5 | Phase 3 | deps: US-4.2 | trace: FR-04, NFR-06, Màn hình 4

**Là** người chơi, **tôi muốn** chọn câu đáp tự nhiên nhất trước khi bom nổ, **để** luyện phản xạ nghe-hiểu.

**Tiêu chí nghiệm thu**
1. Câu hỏi được phát bằng audio (file hoặc `speechSynthesis`) sau thao tác người dùng, kèm tùy chọn "Hiện chữ"; thanh bom 5 giây + 3 bong bóng thoại (1 đúng + 2 nhiễu từ kiểu câu khác), thứ tự theo PRNG.
2. Hết giờ = sai; Cú chuyển `sweat` khi còn ≤ 2 giây.
3. Đồng hồ **tạm dừng** khi tab ẩn/mất focus và khi audio chưa phát xong; không tính giờ lúc tải audio.
4. Cài đặt "Không giới hạn thời gian" (trợ năng) tắt đồng hồ; thưởng không đổi.
5. Không phát được audio (không có file, trình duyệt không hỗ trợ TTS) → tự bật hiện chữ và vẫn chơi được.

---

### US-4.4 · Giải mã hồ sơ — Điền từ vào câu (kiểu Part 5) (`Part5EmailGame`)
> P0 | 5 | Phase 3 | deps: US-4.2 | trace: FR-04, G-04, Màn hình 4

**Là** người chơi, **tôi muốn** điền đúng từ/dạng từ vào câu, **để** học cách dùng từ trong câu.

**Tiêu chí nghiệm thu**
1. Hiển thị tờ email/khung câu với chỗ trống phát sáng + 4 viên gạch (đáp án + 3 nhiễu); chọn → điền vào chỗ trống.
2. Hai chế độ theo dữ liệu: `VOCAB` (4 từ cùng loại, chọn từ đúng nghĩa) và `FORM` (4 dạng của cùng một từ, chọn dạng đúng ngữ pháp — chỉ khi có `word_family`).
3. Sai: hiển thị ghi chú 1 dòng tiếng Việt (ghi chú ngữ pháp do luật US-2.11, hoặc nghĩa của từ đúng) và đánh dấu đáp án đúng.
4. Câu luôn có **đúng một** chỗ trống và đúng một đáp án hợp lệ (validator US-2.1; phát hiện bất thường lúc chạy → bỏ câu, ghi log, thay bằng loại khác).

---

### US-4.5 · Lắp ráp phản xạ — Ghép câu (`SentenceBlocks`)
> P0 | 5 | Phase 3 | deps: US-4.2 | trace: FR-04, Màn hình 4

**Là** người học, **tôi muốn** kéo/chạm các khối từ để ghép thành câu, **để** nhớ cấu trúc câu giao tiếp.

**Tiêu chí nghiệm thu**
1. Khối từ 3D xáo trộn bay lên khay kèm xylophone; hỗ trợ **chạm lần lượt** và **kéo thả** (touch + chuột); có nút "Xóa/hoàn tác".
2. Kiểm tra khi đủ khối hoặc bấm "Kiểm tra"; chỉ chấp nhận thứ tự gốc (MVP), so sánh không phân biệt dấu cách thừa.
3. Sai: hiển thị câu đúng + nghĩa tiếng Việt; từ vào hàng đợi SRS (US-4.7).
4. Bàn phím: thao tác được bằng Tab/Enter (trợ năng cơ bản).

---

### US-4.6 · Thám tử hiện trường — Nghe & chọn hình (`Part1ImageGame`)
> P0 | 5 | Phase 3 | deps: US-4.2, US-2.5 | trace: FR-04, G-03, Màn hình 4

**Là** người chơi, **tôi muốn** nghe một từ/câu rồi chọn đúng hình, **để** gắn âm thanh với hình ảnh.

**Tiêu chí nghiệm thu**
1. Loa 3D rung theo nhịp khi phát audio (file hoặc `speechSynthesis`); 4 thẻ hình (1 đúng + 3 nhiễu lấy hình của từ khác cùng kho), vị trí theo PRNG; nút "Nghe lại".
2. Chỉ xuất hiện ở từ có hình (`EMOJI|PHOTO`); bài không có từ nào đủ điều kiện → vẫn chơi đủ 5 câu bằng loại khác.
3. Hình tải trước khi hiển thị; lỗi tải hình → thay bằng loại câu khác, ghi log.
4. Sai: hiển thị từ + nghĩa Việt của hình đúng.

---

### US-4.7 · Đường ống câu sai → hàng đợi SRS
> P0 | 3 | Phase 2 | deps: US-4.8, US-5.1 | trace: BR-09

**Là** người học, **tôi muốn** từ mình làm sai được tự động đưa vào ôn tập, **để** nhớ lâu mà không phải tự đánh dấu.

**Tiêu chí nghiệm thu**
1. Từ có ít nhất một câu sai trong chặng được ghi `wrong_count++`, `level=0`, `next_review_at` = ngày kế tiếp khi chặng được nộp.
2. Từ đúng hết vẫn vào SRS ở `level=0, interval=1` (BR-09).
3. Câu "làm lại câu sai" (luyện tập) không ghi SRS và không thưởng.
4. Có test: từ sai ngày 1 xuất hiện trong từ ôn của ngày 2.

---

### US-4.8 · Chấm lại ở server: `submit-stage`
> P0 | 5 | Phase 2 | deps: US-4.1, US-5.4 | trace: DEC-08, G-10, TS §4.2

**Là** chủ sản phẩm, **tôi muốn** server tự chấm đáp án, **để** Xu/XP không bị gian lận.

**Tiêu chí nghiệm thu**
1. `POST /api/lessons/submit-stage` nhận `{session_id, stage_idx, attempt_id, answers[]}`; server tái tạo kế hoạch từ `seed` đã lưu và tự tính đúng/sai — **không tin** cờ `correct` từ client.
2. `qid` không thuộc kế hoạch bị bỏ qua; thiếu câu → tính sai; chặng đã nộp trả lại kết quả cũ (idempotent).
3. Chặng phải nộp theo thứ tự (không nộp chặng 3 khi chưa xong chặng 2).
4. Thử nghiệm bảo mật: gửi 1.000 request giả mạo/lặp không tạo thêm Xu/XP; vượt trần Xu/ngày không tạo thêm Xu (US-7.5).
5. Thời gian phản hồi p95 < 200 ms với phiên điển hình.

---

### US-4.9 · Đấu trường TOEIC (Arena)
> P2 | 8 | Later | deps: US-4.1, US-4.2 | trace: FR-12, G-07

**Là** người chơi, **tôi muốn** làm đề tổng hợp 20 câu từ các từ đã học, **để** kiểm tra mình.

**Tiêu chí nghiệm thu**
1. Đề 20 câu từ kho từ đã học (cần ≥ 30 từ), tái tạo được từ `seed`; miễn phí, không giới hạn (không gắn Pro).
2. Điểm = số câu đúng/20 ("điểm luyện tập"), **không** quy đổi điểm TOEIC; server chấm lại như US-4.8.
3. XP Arena theo cấu hình (mặc định 0 để tránh cày); cờ `arena_enabled` (mặc định tắt).

---

## US-4.10 — Game giải trí (bổ sung 2026-12-07)

Khu `/arcade`, tách khỏi bài học (không tính streak, không ghi SRS), sau cờ `arcade_enabled` (mặc định bật).

- **Thợ săn quái vật:** quái mang nghĩa tiếng Việt lao từ xa tới, chọn từ tiếng Anh để phóng phép; câu thứ 5 là rồng trùm (câu điền từ), câu cuối là Rồng chúa. Có các quyền trợ giúp: đóng băng và soi đáp án (mỗi thứ nhận thêm sau mỗi 3 câu liên tiếp đúng).
- **Phi thuyền 3D:** né thiên thạch, hứng sao nạp Nitro (đầy thì được gợi ý loại một cổng sai), rồi lái vào đúng cổng từ vựng; mỗi câu thứ 4 là cổng ngữ pháp. Canvas 2D phối cảnh, không thư viện 3D.

Mỗi lượt 10 câu, **bộ đề riêng cho từng người**: tránh từ của 2 lượt gần nhất, chen tối đa 30% từ người đó từng làm sai khi học.

Server phát đề từ `seed` (`packages/game-engine/src/arcade.ts`), chấm lại khi nộp; thưởng qua `wallet.credit` với khóa `ARCADE:{user}:{run}`, chỉ `rewarded_runs_per_day` lượt đầu mỗi ngày (config `arcade`), vẫn chịu trần Xu/ngày. Cài đặt "Không giới hạn thời gian" áp dụng cho cả hai game.


**Điểm và khiên (chung cho hai game):** mỗi câu đúng được 100 điểm, nhân theo chuỗi đúng (1–2 câu ×1, 3–4 ×2, 5–6 ×3, từ 7 ×4); câu trùm gấp đôi. Cứ 4 câu đúng liên tiếp được một khiên, đỡ đúng một lần sai. Điểm được tính bằng cùng một hàm (`arcadeStep` trong `packages/game-engine`) ở cả giao diện lẫn server, server chấm lại từ đề sinh theo `seed`.

**Chế độ toàn màn hình:** trong lượt chơi, game chiếm toàn bộ màn hình (không hiện menu), có thanh tiến độ 10 câu.

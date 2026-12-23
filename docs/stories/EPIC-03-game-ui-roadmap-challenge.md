# EPIC-03 · 3D Game UI, Bản đồ vùng học & Thẻ Thử Thách

**Mục tiêu:** thư viện UI 3D Glossy, Bản đồ vùng học, và luồng học 15 từ/bài hoạt động trọn vẹn: **thẻ từ ảnh + audio là mặc định**, video 7s là tùy chọn (khi có clip), phụ đề tương tác, đố vui, mở rương cuối bài.
**Ưu tiên:** P0 (lõi) · P1 (video/phụ đề) · **Phase:** 1 (3.1, 3.5), 2 (lõi), 3 (video) · **Màn hình:** 2, 3, 5 · **Tham chiếu:** FR-02, FR-03, BR-01, BR-02, BR-13, v2 §4.1–4.4

> Thiết kế trực quan lấy từ v2 §4 (bảng màu, CSS `.game-bg/.game-title/.btn-3d-green/.challenge-frame`, cây component). Linh vật Cú: dùng placeholder (SVG/emoji) cho đến khi chốt OQ-06.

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

### US-3.1 · Design tokens, font và CSS nền
> P0 | 3 | Phase 1 | deps: US-0.1 | trace: v2 §4.1–4.4, NFR-06

**Là** Dev, **tôi muốn** token màu/viền/bóng và class nền, **để** mọi component 3D dùng cùng một ngôn ngữ.

**Tiêu chí nghiệm thu**
1. `globals.css` + `tailwind.config` chứa toàn bộ màu v2 §4.1 và 4 class lõi §4.4.
2. Font Baloo 2/Nunito (ExtraBold/Black) tải qua `next/font`, hiển thị đúng dấu tiếng Việt (test với chuỗi "Ắ Ằ Ẳ Ẵ Ặ Ề Ễ Ộ Ợ Ữ Ự").
3. Tổ hợp chữ trắng/vàng trên nền đều có viền/bóng đạt tương phản ≥ 4.5:1 (đo bằng công cụ) ở nút CTA, tiêu đề, thẻ đáp án.
4. Có trang `/dev/ui` (chỉ môi trường dev) hiển thị mọi component và trạng thái (như Storybook gọn).

---

### US-3.2 · `GameButton3D`
> P0 | 3 | Phase 2 | deps: US-3.1, US-3.5 | trace: v2 §4.2

**Là** người học, **tôi muốn** nút bấm nổi 3D có cảm giác nhấn lún, **để** tương tác như chơi game.

**Tiêu chí nghiệm thu**
1. Biến thể: `green` (chính/đúng), `red` (đóng/sai), `orange`, `purple` (ngữ cảnh/Pro), `ghost`; trạng thái `default/pressed/disabled/loading`.
2. Press physics: viền đáy 6px → lún 4px khi `:active`/chạm; gọi hook phát SFX "bụp".
3. Vệt bóng kính ở cạnh trên; focus-visible có vòng rõ ràng; `aria-label` bắt buộc khi chỉ có icon.
4. Với `prefers-reduced-motion`: bỏ chuyển động, giữ đổi màu.
5. Vùng chạm tối thiểu 44×44 px.

---

### US-3.3 · `TopHudBar`, `CoinPill`, `FireProgressBar`, thanh Level/XP
> P0 | 5 | Phase 2 | deps: US-3.1, US-3.4 | trace: v2 §4.3 màn 2,3, BR-05

**Là** người chơi, **tôi muốn** thanh HUD cố định hiển thị Streak/Xu/Level và tiến độ, **để** luôn thấy mình đang ở đâu.

**Tiêu chí nghiệm thu**
1. HUD hiển thị 🔥 Streak (giá trị **hiệu lực**), 🪙 Xu, `Lv N` + thanh XP tới level kế (nhãn "MAX" khi đạt đỉnh); nền `rgba(0,35,90,0.55)`. Biểu tượng 💎/PRO **ẩn** cho đến khi bật `payments_enabled`.
2. `FireProgressBar` nhận `value/max` (vd 3/5), có hoạt ảnh lửa; tắt khi reduced-motion.
3. Số Xu/XP thay đổi có hiệu ứng đếm; cập nhật từ `GET /api/me` và từ kết quả `submit-stage`.
4. Trong màn học: nút thoát đỏ tròn "X" → xác nhận "Thoát? Tiến độ chặng này sẽ được giữ".

---

### US-3.4 · `MascotOwl` (Linh vật Cú) và biểu cảm
> P0 | 5 | Phase 2 | deps: US-3.1 | trace: v2 §4.2, OQ-06

**Là** người học, **tôi muốn** Cú phản ứng theo kết quả, **để** có cảm giác được đồng hành.

**Tiêu chí nghiệm thu**
1. Component nhận `state`: `idle | cheer | sweat | cool | sad | sleep`; mapping sự kiện: đúng → `cheer`, còn ≤ 2 giây ở Part 2 → `sweat`, combo ≥ 3 → `cool`, sai → `sad`.
2. Hỗ trợ trang phục đang trang bị (props `outfit`); mặc định khi chưa có.
3. Dùng asset placeholder được; thay asset thật không đổi API component.
4. Hoạt ảnh tải lười (Lottie/Rive) và không vượt ngân sách NFR-13.

---

### US-3.5 · Audio manager (nhạc nền, SFX, mở khóa autoplay)
> P0 | 3 | Phase 1 | deps: US-0.1 | trace: NFR-15, BR-13

**Là** người học, **tôi muốn** âm thanh game vui tai và tôi kiểm soát được, **để** học thoải mái ở mọi nơi.

**Tiêu chí nghiệm thu**
1. Không phát âm thanh trước thao tác đầu tiên (mở khóa AudioContext khi chạm đầu tiên) — test trên iOS Safari và Android Chrome.
2. Preload SFX nhỏ (bụp, đúng, sai, xu, rương, xylophone); hook `useSfx(name)`.
3. Cài đặt nhạc/SFX (US-1.9) có hiệu lực tức thì; mặc định tôn trọng chế độ im lặng của thiết bị khi có thể.
4. Phát audio từ vựng hỗ trợ tốc độ 0.75× / 1.0× / 1.25× (`playbackRate`, giữ cao độ).

---

### US-3.6 · App shell: `BottomNav3D`, `DesktopSidebar`, layout
> P0 | 3 | Phase 2 | deps: US-3.2, US-3.3 | trace: v2 §4.3 màn 2

**Là** người chơi, **tôi muốn** điều hướng giữa Bản đồ, Cửa hàng, Kho đồ, Hồ sơ, **để** truy cập nhanh.

**Tiêu chí nghiệm thu**
1. Mobile: Bottom Nav 4 nút nổi 3D (Bản đồ / Cửa hàng / Kho đồ / Hồ sơ), highlight tab hiện tại; ≥ 1024px: Sidebar.
2. Ẩn nav trong chế độ học (thẻ từ/mini-game) để toàn màn hình.
3. Hỗ trợ safe-area iOS; không che nội dung.
4. Mục bị tắt bằng feature flag không hiển thị.

---

### US-3.7 · Màn hình Bản đồ Đảo Vùng học (Zone Map)
> P0 | 8 | Phase 2 | deps: US-3.3, US-3.6, US-2.6, US-7.3 | trace: FR-02, BR-01, BR-07, Màn hình 2

**Là** người chơi, **tôi muốn** thấy các vùng học như một bản đồ phiêu lưu và vào chơi ngay, **để** không phải nghĩ hôm nay học gì.

**Tiêu chí nghiệm thu**
1. `GET /api/zones` trả: từng zone (tên, `min_level`, `locked`, số bài đã hoàn thành/tổng bài đã publish, sao trung bình) và phiên đang dở (nếu có).
2. Banner nhiệm vụ viền cam: nút **"Chơi ngay"** (bài ngẫu nhiên trong các vùng đã mở) hoặc **"Tiếp tục bài đang dở"**.
3. Đường uốn lượn qua các vùng (Văn phòng, Kho vận, Sân bay…): vùng mở hiển thị tiến độ `đã chơi/tổng`; vùng khóa có ổ khóa + "Cần Lv N"; vùng chơi gần nhất có Cú nhún nhảy.
4. Chạm vùng đã mở → `POST /api/lessons/start {zone}` (US-7.3); chạm vùng khóa → giải thích cách mở khóa.
5. Zone chưa có bài publish → "Sắp ra mắt". Không có khái niệm ngày/khóa theo thời gian; đạt MAX → mọi vùng đã mở.

---

### US-3.9 · `ChallengeFrame` và `YouTubeClipPlayer`
> P1 | 8 | Phase 3 | deps: US-3.1, US-3.2, US-3.5, US-3.11 | trace: FR-03, BR-13, G-02, Màn hình 3

**Là** người học, **tôi muốn** xem clip đúng 7 giây chứa từ đang học và lặp lại được, **để** nghe từ trong ngữ cảnh thật.

**Tiêu chí nghiệm thu**
1. Khung `challenge-frame` (viền cam 5px/10px đáy, nền `#FFF7D6`) chứa player; player dùng IFrame API với `start/end`; tự dừng tại `end_sec` (sai số ≤ 0,5 giây).
2. Nút "↻ Lặp đoạn 7s" phát lại từ `start_sec`; bắt đầu **muted** nếu trình duyệt chặn autoplay, có nút bật tiếng.
3. Player tải IFrame API một lần cho cả phiên học và tái sử dụng giữa các thẻ (không tạo lại iframe mỗi từ).
4. **Không có bất kỳ phần tử nào phủ lên vùng player** (chính sách YouTube); phụ đề ở ngoài (US-3.10).
5. `rel=0`, `playsinline=1`, `modestbranding`; tắt điều khiển không cần thiết nhưng không che nút của YouTube.
6. Khi không có `video_clip` hoặc `health.status=BROKEN` → render thẳng `FallbackMediaCard` (US-3.11), không tải YouTube.

---

### US-3.10 · `InteractiveSubtitle` (phụ đề song ngữ tương tác)
> P1 | 5 | Phase 3 | deps: US-3.9 | trace: FR-03, Màn hình 3

**Là** người học, **tôi muốn** bấm vào từng từ trong phụ đề để xem nghĩa và nghe phát âm, **để** hiểu ngay trong ngữ cảnh.

**Tiêu chí nghiệm thu**
1. Phụ đề EN hiển thị **dưới/ngoài** player; tách từng từ thành vùng bấm; từ mục tiêu được tô sáng.
2. Bấm từ mục tiêu → popover: phiên âm, `meaning_vi`, nút nghe (`audio_url`); từ khác trong câu: popover chỉ có nút nghe TTS trình duyệt (`speechSynthesis`) nếu khả dụng, không gọi API nào.
3. Công tắc ẩn/hiện dịch tiếng Việt (`subtitle_vi`); mặc định hiện.
4. Popover đóng bằng chạm ngoài/Esc; điều hướng bằng bàn phím được.

---

### US-3.11 · `MediaCard` mặc định (ảnh + audio) và fallback video
> P0 | 5 | Phase 2 | deps: US-3.1, US-3.2, US-3.5 | trace: NFR-04, BR-13, G-02

**Là** người chơi, **tôi muốn** thẻ từ luôn có hình và âm thanh dùng được dù không có video, **để** không bao giờ bị kẹt.

**Tiêu chí nghiệm thu**
1. `MediaCard` là hiển thị **mặc định** của thẻ từ: hình (emoji/ảnh `.webp`, hoặc thẻ chữ màu theo `pos` nếu `image.kind='NONE'`) + nút Audio (file mp3 hoặc `speechSynthesis` khi `audio.tts='BROWSER'`).
2. Khi từ có `video_clip` (US-3.9) mà video lỗi (`onError` mã 2, 5, 100, 101, 150), player chưa `ready` sau 2 giây, mất mạng hoặc bị chặn nhúng → chuyển sang `MediaCard` trong **≤ 2 giây**, giữ nguyên phụ đề và câu đố.
3. Hình tải lười, không nhảy layout; thiếu hình + thiếu audio vẫn hiển thị được (không vỡ).
4. Ghi `video_fallback_shown {reason}` (chỉ khi từ có clip); mỗi (word_id, reason) tối đa một sự kiện/phiên.
5. Test tự động giả lập từng loại lỗi video (Playwright, chặn domain youtube).
6. Nút "Báo lỗi" gửi `content_reports` (US-8.6).

---

### US-3.12 · `QuickQuizGrid` — câu đố nghĩa tức thì
> P0 | 5 | Phase 2 | deps: US-3.2, US-4.1 | trace: FR-04, G-04, Màn hình 3

**Là** người học, **tôi muốn** chọn nghĩa đúng ngay dưới video, **để** nhớ từ ngay khi vừa gặp.

**Tiêu chí nghiệm thu**
1. 3–4 thẻ đáp án 3D nhiều màu + icon; 1 đúng, nhiễu **cùng `pos`** lấy bằng PRNG từ `distractor_ids`; vị trí đáp án đúng ngẫu nhiên.
2. Đúng: sparkle + SFX + Cú `cheer`; Sai: thẻ rung nhẹ, đánh dấu đáp án đúng, cho đi tiếp (không phạt).
3. Câu trả lời được ghi vào kết quả chặng để nộp (US-4.8); đáp án và nhiễu **giống nhau** khi tải lại trang (deterministic theo seed).
4. Không có từ nhiễu trùng nghĩa đúng hoặc trùng nhau (test với dữ liệu 30 ngày).

---

### US-3.13 · `FloatingWordCard`, ví dụ và phát âm
> P1 | 3 | Phase 2 | deps: US-3.11, US-3.5 | trace: v2 §4.2, Màn hình 3

**Là** người chơi, **tôi muốn** thấy hình minh họa từ và xem ví dụ, **để** hiểu cách dùng.

**Tiêu chí nghiệm thu**
1. Thẻ từ nổi (viền vàng, hơi nghiêng) ở góc khung thử thách; chạm để nghe phát âm.
2. Danh sách ví dụ EN/VI từ `examples` (bấm để nghe); nếu ví dụ có tag `WORK`/`LIFE` thì hiện 2 nút `[💼 Công việc]` `[🏠 Đời sống]` để lọc, nếu không có tag thì chỉ hiện danh sách.
3. Thiếu hình → thẻ chữ mặc định (không vỡ layout).

---

### US-3.14 · Bộ điều khiển luồng chặng (state machine) và khôi phục tiến độ
> P0 | 8 | Phase 2 | deps: US-3.11, US-3.12, US-4.8, US-7.3 | trace: BR-02, FR-02, Màn hình 3

**Là** người chơi, **tôi muốn** học liền mạch 5 từ rồi chơi mini-game và có thể thoát/vào lại, **để** chơi vào thời gian rảnh.

**Tiêu chí nghiệm thu**
1. Máy trạng thái: `INTRO → [WORD_i → QUIZ_i] ×5 → ROUND(5 câu + từ ôn) → STAGE_SUMMARY → (chặng kế | LESSON_SUMMARY)`; không có đường tắt bỏ qua quiz.
2. Thoát/đóng tab giữa chừng → vào lại tiếp tục đúng từ/câu đang dở (lưu cục bộ + đồng bộ `lesson_session`); chặng đã nộp không phải làm lại.
3. Nộp kết quả chặng bằng `submit-stage` với `attempt_id` ổn định; mất mạng khi nộp → hiển thị thử lại **không** mất dữ liệu đã làm, nộp lại không thưởng đôi.
4. Nút CTA "TIẾP TỤC ĐỂ NHẬN XU! +N" hiển thị đúng số Xu *thực nhận* theo phản hồi server (có thể 0 nếu chạm trần Xu/ngày — khi đó hiển thị "+XP").
5. `lesson_started`, `word_card_viewed`, `stage_completed` được ghi đúng thời điểm.
6. Test E2E: hoàn thành một bài đầy đủ trên dữ liệu thật.

---

### US-3.15 · Màn hình Tổng kết bài & Mở Rương Kho Báu
> P0 | 5 | Phase 2 | deps: US-3.14, US-3.4, US-6.1, US-7.4 | trace: BR-03, BR-04, Màn hình 5

**Là** người chơi, **tôi muốn** mở rương sau khi xong 3 chặng, **để** nhận thưởng và thấy tiến bộ.

**Tiêu chí nghiệm thu**
1. Rương lắc lư; chạm để mở → Xu bay vào ví; hiển thị 3 thẻ: Độ chính xác (%), Xu nhận được, XP nhận được kèm thanh Level (nếu lên level → chuyển sang modal US-7.4).
2. `POST /api/lessons/claim-chest` idempotent (`CHEST:{user}:{session}`): refresh/mở lại không thưởng thêm, trả cùng dữ liệu.
3. Hiển thị số sao (1–3) của bài và mốc streak (7/30/100) nếu đạt.
4. Hai nút: **"CHƠI BÀI TIẾP"** (gọi `lessons/start`) và "VỀ BẢN ĐỒ".
5. Hiệu ứng tắt/đơn giản khi reduced-motion.

---

### US-3.16 · Trạng thái loading / lỗi / rỗng / offline cho màn hình lõi
> P0 | 3 | Phase 2 | deps: US-3.1 | trace: PRD §8, NFR-12

**Là** người học, **tôi muốn** biết app đang làm gì khi tải/lỗi/mất mạng, **để** không tưởng app bị treo.

**Tiêu chí nghiệm thu**
1. Mỗi màn hình trong PRD §8 có skeleton, lỗi mạng (nút "Thử lại"), trạng thái rỗng, và banner offline.
2. Lỗi `LOCKED`, `NOT_PUBLISHED`, `PATH_COMPLETE`, `FEATURE_DISABLED` hiển thị thông điệp riêng thân thiện, không hiện mã lỗi thô.
3. Không có màn hình trắng khi API lỗi (error boundary); lỗi được báo lên Sentry.

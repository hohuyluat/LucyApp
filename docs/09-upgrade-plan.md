# 09 — Kế hoạch nâng cấp: học 3 tháng, nhắm TOEIC 750+

> Cập nhật 2026-12-25 (mục 8). Hướng đi đã được chủ sản phẩm duyệt ngày 2026-12-24, kèm mục tiêu ở mục 1. Thứ tự ở đây thay cho mục 8 của [06-multiplayer-roadmap.md](06-multiplayer-roadmap.md).

## 1. Mục tiêu

Người học dùng app đều mỗi ngày trong 3 tháng: học được nhiều từ và nhớ chính xác, lên level, đủ sức thi TOEIC 750+, luyện cả nghe, nói, đọc, viết trên bộ đề sát đề thật, **mỗi tháng có thêm ít nhất 5 bộ đề**.

Ba điều cần hiểu đúng:
- **750 là điểm bài Nghe–Đọc** (thang 990). Nói và Viết là hai bài thi riêng, mỗi bài thang 200, nên phải có mục tiêu riêng.
- **App không bảo đảm được điểm thi.** Kết quả còn tùy trình độ đầu vào và thời gian học. App đo được số từ đã thuộc, tỷ lệ đúng từng Part và xu hướng qua các đề; chỉ hứa những gì đo được.
- **Đề của ETS có bản quyền**, không được chép vào app nếu chưa có giấy phép. "Đề thật" ở đây là đề có giấy phép hoặc đề do người soạn theo đúng cấu trúc.

### Lộ trình 90 ngày cho người học
| Mỗi ngày | Khối lượng | Cơ sở |
|---|---|---|
| Từ mới | 15 từ (1 bài) → 1.350 từ sau 90 ngày | `review.new_words_goal` |
| Ôn từ đến hạn | Trung bình 74 từ/ngày, tháng cuối 98, ngày cao nhất 127 | Mô phỏng ở `game-engine/test/review.test.ts`, giả định nhớ đúng 90% |
| Luyện đề | Một phần đề theo Part; cuối tuần một đề đủ, có giờ | Đợt 3 |

Theo mô phỏng, học đủ thì khoảng 1.100 từ đạt mức "đã thuộc" sau 90 ngày. Tăng lên 20 từ/ngày thì tháng cuối phải ôn khoảng 130 từ mỗi ngày; 30 từ/ngày là 200. Vì vậy mặc định để 15.

## 2. Hiện trạng đo được (trước đợt 1)

| Hạng mục | Kết quả | Ý nghĩa |
|---|---|---|
| Test | Engine, nội dung, web đều đạt; đối soát ví 0 lệch | Nền kỹ thuật vững, không cần viết lại |
| Tải, 1 máy chủ | 209 request/giây: p95 ≤ 109 ms, 0 lỗi. Đặt mục tiêu 600 thì chỉ đạt 348 và p95 của nộp chặng lên 2,0 giây, vẫn 0 lỗi | Đủ cho beta; chưa cần Redis hay chạy nhiều máy |
| Bài học đang phát hành | 2 bài, 30 từ, đều là `DEV-FIXTURE` | Lên production là **0 bài** |
| Bài nháp | 17 bài, 255 từ; 0 file âm thanh, 0 hình, 0 câu kiểu Part 2 | Cổng Release cần 60 bài (900 từ) |
| Ôn tập | Mỗi bài thêm 15 từ mới, thế giới sống thêm tối đa 15 từ/ngày, nhưng mỗi bài chỉ ôn tối đa 5 từ | Từ đến hạn dồn lại, và người chơi không thấy còn bao nhiêu |
| KPI giữ chân | Chỉ tính người có `lesson_started` | Ai quay lại để nói chuyện hoặc chơi game bị tính là đã bỏ |

Điều kiện đo tải: máy 20 nhân; máy chủ, Mongo và công cụ bắn tải chạy chung; mỗi mức 20 giây; kho 2 bài. Con số trên hosting thật sẽ khác.

### Nguồn mở không đủ để thành app TOEIC
Chạy lại bộ lọc hiện có trên toàn bộ danh sách từ:

| Mức kiểm chứng nghĩa | Tổng số từ dùng được | Trong đó thuộc danh sách TOEIC (1.250 từ) |
|---|---|---|
| Nghĩa có trong ≥ 3 câu dịch của người (mức đang dùng) | 1.130 | **78** |
| Nghĩa có trong ≥ 1 câu dịch | 1.897 | 246 |
| Lấy nghĩa đầu tiên của từ điển, không kiểm chứng | 2.553 | 463 |

Máy lo được phần từ thông dụng. Từ TOEIC phải có người chọn nghĩa và viết câu.

### Lỗi thấy trong bài nháp
- Sai chủ đề: `contract` ở Sức khỏe, `cat` ở Văn phòng, `butter` ở Mua sắm, `income` ở Sân bay.
- Sai nghĩa theo ngữ cảnh: `degree` = "độ" ở Phỏng vấn, `tie` = "dây giày" ở Mua sắm.
- 8/17 bài có từ trùng nghĩa trong cùng bài, ví dụ `blue` và `green` đều là "xanh".

## 3. Các đợt

### Đợt 1 — Vòng học và thước đo (đã code 2026-12-24)

| # | Việc | Cách làm |
|---|---|---|
| 1.1 | **Chế độ Ôn tập** (`/review`) | Mỗi phiên 20 từ, quá hạn lâu nhất trước. Từ mới chỉ hỏi nhận biết, từ gần thuộc phải tự viết hoặc điền vào câu. Server chấm; chỉ từ còn đến hạn mới có thưởng |
| 1.2 | **Chặn dồn từ** | Bỏ lỡ từ 40 từ trở lên: trang chủ đưa nút Ôn lên trước, thế giới sống ngừng thêm từ mới |
| 1.3 | **"Đã thuộc" chính xác hơn** | Chơi lại bài trong ngày không còn đẩy từ lên bậc; phải nhớ đúng qua các lần ôn giãn cách |
| 1.4 | **Streak** | Phiên ôn đúng từ 5 từ trở lên cũng giữ chuỗi ngày |
| 1.5 | **KPI giữ chân** | Tính mọi hoạt động học; thêm số riêng cho bài học |
| 1.6 | **Kế hoạch hôm nay và tiến bộ** | Trang chủ hiện từ cần ôn, từ mới đã học; Hồ sơ hiện số từ đã thuộc, đang học, hay sai |

Mọi con số chỉnh ở `app_config.review`.

### Đợt 2 — Nội dung thật (đường găng)

| # | Việc | Ai làm | Xong khi |
|---|---|---|---|
| 2.1 | QA tự báo lỗi từ trùng nghĩa trong bài; sửa cách xếp vùng, từ không rõ vùng thì đưa về "Ôn TOEIC chung" | Code | 0 bài trùng nghĩa |
| 2.2 | Xuất bảng 1.250 từ TOEIC ra CSV: các nghĩa trong từ điển, câu Tatoeba nếu có, cột trống cho người chọn hoặc viết; nhập lại có kiểm tra (theo mẫu `translate-export`) | Code | Nhập lại được, dòng thiếu tên người biên soạn bị từ chối |
| 2.3 | Biên soạn và duyệt: sửa 255 từ nháp, thêm 645 từ để đủ 60 bài; rồi thêm 450 từ nữa cho đủ lộ trình 90 ngày. Ưu tiên danh sách TOEIC | **Người** | 60 bài để phát hành, 90 bài để đủ 3 tháng |
| 2.4 | Hình: gắn emoji hoặc ảnh giấy phép mở cho từ cụ thể | Code + người duyệt | Dạng nghe chọn hình xuất hiện trong bài thật |
| 2.5 | Âm thanh: tìm bản ghi giọng người có giấy phép mở; thiếu thì vẫn dùng giọng trình duyệt | Code, cần kiểm giấy phép | Báo cáo độ phủ trên 900 từ |

Có 20 bài tốt là đủ mở beta nhỏ; 60 bài là điều kiện Release.

### Đợt 3 — Bộ đề và bốn kỹ năng
Lúc lập kế hoạch, `toeic_target` chỉ dịch độ khó lên xuống một bậc và app chưa có bộ đề nào. Phần đã làm: mục 8.

| # | Việc | Xong khi |
|---|---|---|
| 3.1 | **Kho đề Nghe–Đọc**: 7 Part, 200 câu, 120 phút; câu đơn và câu theo nhóm (đoạn nghe, đoạn đọc), hình, âm thanh, giải thích, giấy phép từng câu | Một đề mẫu nhập được, kiểm tra đủ số câu từng Part và giấy phép |
| 3.2 | **Nhập đề hàng loạt** từ Excel/CSV kèm thư mục âm thanh và hình; xem trước, duyệt, hẹn ngày mở | Đề thiếu câu, thiếu âm thanh hoặc thiếu giấy phép bị từ chối, chỉ rõ dòng lỗi |
| 3.3 | **Lịch 5 đề/tháng**: trang quản trị báo tháng này đã sẵn mấy đề; dưới 5 thì cảnh báo | Đến ngày thì đề tự mở cho người học |
| 3.4 | **Làm đề**: cả đề có giờ, hoặc từng Part; server giữ giờ và không gửi đáp án trước khi nộp; mất mạng làm tiếp được | Đáp án không xuất hiện trong response trước khi nộp |
| 3.5 | **Sau khi nộp**: tỷ lệ đúng từng Part, xem lại câu sai có giải thích, từ trong câu sai vào lịch ôn, biểu đồ qua các đề | Người học biết Part yếu nhất và việc cần làm tiếp |
| 3.6 | **Bài xếp trình độ** lúc bắt đầu và kế hoạch 90 ngày theo điểm mục tiêu | Có mốc so sánh đầu vào và sau 30, 60, 90 ngày |
| 3.7 | **Viết**: đủ các dạng của bài Viết, có giờ; máy kiểm tra số từ và từ bắt buộc; đối chiếu bài mẫu, chấm theo tiêu chí | Hiện điểm ngay theo thang, không lưu DB |
| 3.8 | **Nói**: ghi âm theo đúng thời gian chuẩn bị và trả lời, nghe lại cạnh bài mẫu, chấm theo tiêu chí | Ghi âm được trên Android và iPhone |

Điểm quy đổi ra thang 990 chỉ hiện dưới dạng **khoảng ước tính**, kèm bảng quy đổi có nguồn. Kỹ thuật giấu đáp án ở 3.4 cũng là nền cho thi đấu ở đợt 5.

**Khối lượng nội dung:** 5 đề Nghe–Đọc mỗi tháng là 1.000 câu, 3 tháng là 3.000 câu kèm âm thanh. Quy tắc của dự án không cho dùng AI tạo nội dung, nên câu hỏi dựng bằng luật từ dữ liệu mở (mục 8), do người soạn, hoặc mua bản quyền.

### Đợt 4 — Beta 20–50 người
- Chọn hosting, bật HTTPS, email, cảnh báo, sao lưu ra ngoài máy chủ (`runbooks/launch-checklist.md`).
- Đo trên ít nhất 2 điện thoại Android tầm trung và 1 iPhone cũ; máy yếu tự chuyển sang đồ họa nhẹ. Chưa có số đo nào trên máy thật.
- Bỏ `'unsafe-inline'` trong CSP (SEC-4); gắn Turnstile vào form đăng ký và quên mật khẩu; mở rộng test XSS (SEC-3).
- Duyệt văn bản pháp lý và đặt email liên hệ thật.
- Chạy 1 máy chủ, nên giới hạn tần suất trong bộ nhớ (SEC-5) vẫn dùng được.

### Đợt 5 — Chơi cùng nhau
Điều kiện mở: giữ chân ngày 1 ≥ 40%, ngày 7 ≥ 20%, mẫu ≥ 30 người. Đạt thì làm **giải đấu hằng ngày** và **đấu bóng ma** trước, vì không cần hạ tầng mới. Trùm thế giới và đấu 1v1 xét sau.

## 4. Thứ tự

1. Đợt 1: đã code.
2. Code tiếp 3.1 → 3.5 (kho đề, nhập đề, làm đề) cùng 2.1, 2.2. Không phải chờ nội dung: thử bằng dữ liệu `DEV-FIXTURE`.
3. Song song, người soạn làm từ vựng (2.3) và bộ đề đầu tiên.
4. Có 20 bài và 1 bộ đề đã duyệt thì mở beta (đợt 4). Phát hành chính thức khi có 60 bài và 5 bộ đề, kèm nguồn cho 5 đề của tháng kế tiếp.
5. 3.6 → 3.8 làm trước khi phát hành chính thức.

## 5. Chưa làm
Thanh toán, Kim cương, Pro, thông báo đẩy, Redis, WebSocket, bang hội, thêm cảnh 3D. Chưa mục nào giải quyết được chỗ nghẽn hiện tại.

## 6. Rủi ro
| Rủi ro | Cách xử lý |
|---|---|
| Không có nguồn 5 đề mỗi tháng | Có thể mở theo từng Part trước; không hứa "5 đề/tháng" với người học khi kho chưa có sẵn ít nhất 1 tháng |
| Đề lấy từ nguồn vi phạm bản quyền | Mỗi câu bắt buộc có nguồn và giấy phép; thiếu thì không phát hành được |
| Chấm Nói và Viết không dùng AI nên kém chi tiết | Tự chấm theo tiêu chí và bài mẫu; người chấm là lựa chọn thêm |
| Khối lượng ôn 70–130 từ/ngày làm người học nản | Phiên ngắn 20 từ, theo dõi tỷ lệ hoàn thành trong beta rồi chỉnh `new_words_goal` |
| 3D chậm trên điện thoại thật | Đo sớm; có thể mặc định đồ họa nhẹ cho điện thoại bằng cờ |

## 7. Chủ sản phẩm đã quyết (2026-12-24)
- **Bộ đề**: lấy từ nguồn miễn phí trên mạng, luyện theo Part, đủ 7 Part, không cần chung một mã đề; chọn làm trong 10, 15 hoặc 20 phút; có chấm điểm và giải thích đáp án.
- **Nói và Viết**: hiện kết quả ngay theo thang điểm, không lưu DB.
- **Từ vựng**: lấy trên mạng, tối thiểu 1.500 từ, lưu vào hệ thống.
- Còn mở: ngân sách hosting.

## 8. Kho luyện đề và 1.500 từ (đã code, cập nhật 2026-12-25)

### Luyện đề (`/exam`)
Chọn một Part, bài trộn Nghe hoặc bài trộn Đọc, rồi chọn 10, 15 hoặc 20 phút. Server phát đề không kèm đáp án, chấm khi nộp, hiện lời giải thích từng câu và nguồn. Lượt sau ưu tiên câu chưa gặp.

Kho có **3.697 câu**, Part nào cũng đủ ít nhất 15 đề thật, tức 5 đề/tháng trong 3 tháng (`apps/web/test/exam.test.ts` chặn nếu tụt xuống dưới):

| Part | Số câu | Bằng mấy đề thật | Nguồn | Luật |
|---|---|---|---|---|
| 1 | 120 | 20 | Ảnh Open Images + lời tả của người (Localized Narratives) | `part1.ts` |
| 2 | 400 | 16 | Hội thoại Schema-Guided Dialogue | `dialog.ts` |
| 3 | 600 (200 đoạn) | 15,4 | Hội thoại Schema-Guided Dialogue | `dialog.ts` |
| 4 | 462 (214 đoạn) | 15,4 | Belebele / FLORES 160 đoạn, OneStopQA 54 đoạn | `reading.ts`, `press.ts` |
| 5 | 1.017 | 33,9 | Câu Tatoeba | `cloze.ts` |
| 6 | 243 (63 đoạn) | 15,2 | GOV.UK 45 đoạn, Belebele 18 đoạn | `notice.ts` |
| 7 | 855 (369 bài) | 15,8 | Belebele 183 bài, OneStopQA 56 bài, 130 bảng biểu | `reading.ts`, `press.ts`, `listing.ts` |

Ba nguồn thêm vào ngày 2026-12-24:
- **OneStopQA** (CC BY-SA 4.0): bài báo The Guardian viết lại cho người học, câu hỏi do người soạn và có người làm thử. Câu có từ 3 người thử trở lên mà dưới 60% chọn đúng thì bỏ.
- **GOV.UK** (Open Government Licence v3.0): đoạn hướng dẫn về việc làm, đi lại, nhà ở. Phần lớn đoạn có 4 chỗ trống: 3 chỗ điền từ và 1 chỗ chọn cả câu như đề thật (52 câu dạng này).
- **Bảng biểu** (giờ tàu xe, chuyến bay, khách sạn, nhà thuê, sự kiện, thuê xe, nhà hàng, điểm tham quan): số liệu lấy từ Schema-Guided Dialogue, đáp án được tính từ bảng và chỉ ra câu khi bảng cho đúng một đáp án.

Nói 186 đề (đọc to, tả ảnh, trả lời câu hỏi, đọc bảng thông tin, nêu ý kiến) và Viết 101 đề (câu theo ảnh, email, bài luận). Máy kiểm phần đo được (thời gian nói, số từ, từ bắt buộc), người học tự chấm theo tiêu chí cạnh bài mẫu, điểm quy ra thang 200 hiện ngay. **Không lưu gì vào DB.**

- Dựng lại kho: `pnpm --filter web exam:build`. Lần đầu tải khoảng 700 MB nguồn vào `content/.cache/exam`; cần `unzip`, `bzip2`, `ffmpeg` và kho câu Tatoeba (chạy `content import-open --dry-run` trước). Luật ở `packages/content/src/exam/`, test ở `packages/content/test/exam.test.ts` và `exam-sources.test.ts`. Số câu tối đa của từng nguồn: `LIMIT` trong `apps/web/scripts/exam-build.ts`.
- Thời gian, số lượt có thưởng, XP/Xu mỗi câu đúng: `app_config.exam`. Tắt cả tính năng: cờ `exam_enabled`.
- Điểm 5–495 mỗi phần là **ước tính** từ tỷ lệ đúng, không phải bảng quy đổi của ETS.

**Giới hạn cần biết**
- Câu hỏi do luật dựng từ dữ liệu mở, không phải đề ETS và chưa có người duyệt từng câu.
- Part 4 và bài đọc của Part 7 là bài báo và bài bách khoa ngắn. Chưa có email, quảng cáo hay bộ 2–3 bài đọc cùng lúc như đề thật.
- Giá và giờ trong bảng biểu là dữ liệu mẫu từ năm 2019, chỉ để luyện đọc.
- Bản dịch cả bài chỉ có ở bài Belebele (160 đoạn Part 4, 18 đoạn Part 6, 183 bài Part 7). Bảng biểu có dịch câu hỏi; OneStopQA chưa có bản dịch.
- Phần nghe dùng giọng đọc của trình duyệt, chất lượng tùy máy.
- Đủ dùng khoảng 3 tháng. Belebele và OneStopQA đã dùng hết, nên từ tháng thứ tư Part 4 và bài đọc của Part 7 cần nguồn mới. Bảng biểu còn dư nhiều (dựng được khoảng 1.500 bộ, mới dùng 130), GOV.UK mới dùng 45 trong 266 đoạn qua lọc.
- Ghi âm chỉ chạy trên `localhost` hoặc HTTPS. Mở app bằng địa chỉ IP nội bộ qua `http://` thì phần Nói không ghi âm được.

### Từ vựng
Kho từ tăng từ 482 lên **1.697 từ**: 1.500 từ trong 100 bài đang phát hành, 197 từ ở thị trấn. Mọi nghĩa đều do người viết, không dịch máy:
- 1.215 từ mới: nghĩa ở Wiktionary, có câu dịch Tatoeba xác nhận (`checkedMeaning` trong `open.ts`; từ bị loại ghi ở `open-rejects.ts`). Danh sách để đọc soát: `content/out/import-open.txt`.
- 255 từ của 17 bài nháp cũ: nghĩa ở Wiktionary tiếng Việt và có trong ít nhất 3 câu dịch Tatoeba; đã sửa 10 từ sai nghĩa trước khi phát hành.
- 30 từ của 2 bài `DEV-FIXTURE` là dữ liệu chạy thử. Bỏ hai bài này đi vẫn còn 1.669 từ.

Các bài được phát hành **không qua duyệt tay từng bài**, theo quyết định của chủ sản phẩm ngày 2026-12-24 (có ghi trong nhật ký quản trị). Gỡ một bài: `pnpm --filter web content unpublish <mã bài>`. Điều kiện "60 bài đã duyệt" trong `runbooks/launch-checklist.md` vì vậy vẫn chưa đạt.

### Còn lại của đợt 3
1. Email, quảng cáo và bộ nhiều bài đọc cho Part 7; nguồn mới cho Part 4 từ tháng thứ tư. Nguồn đọc cho tháng 2 và 3 đã đủ.
2. Từ trong câu làm sai tự vào lịch ôn; biểu đồ tiến bộ từng Part.
3. Bài xếp trình độ đầu vào và kế hoạch 90 ngày (3.6).
4. Âm thanh thu sẵn thay giọng trình duyệt (2.5).

# EPIC-05 · SRS, Streak & Nộp kết quả

**Mục tiêu:** ôn tập ngắt quãng đúng quy tắc, streak/khiên theo múi giờ, và **một đường nộp kết quả duy nhất (ACID)** để cộng điểm, Xu, level an toàn. Nhắc học Push/Email để **làm sau**.
**Ưu tiên:** P0 (lõi) · **Phase:** 1 (5.1), 2 (5.3, 5.4), 3 (5.2, 5.7, 5.10) · **Tham chiếu:** FR-05, BR-04, BR-08, BR-09, TS §4.2–4.4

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

### US-5.1 · Hàm SRS (ladder 1/3/7/14/30)
> P0 | 5 | Phase 1 | deps: US-0.4 | trace: FR-05, BR-09, TS §4.5

**Là** Dev, **tôi muốn** hàm SRS thuần và được test kỹ, **để** lịch ôn luôn đúng.

**Tiêu chí nghiệm thu**
1. `applyReview(progress, result, today)` thực thi chính xác TS §4.3: đúng → lên bậc, `interval=ladder[level]`; sai → `level=0, interval=1, wrong_count++`.
2. `enrollNewWord(...)` đưa từ mới vào `level=0, interval=1`.
3. `next_review_at` tính theo **ngày lịch local** 00:00 của user (không theo 24h trôi).
4. Test bảng: ≥ 30 ca (chuỗi đúng liên tiếp, sai giữa chuỗi, qua ranh giới múi giờ, từ trả lời nhiều lần trong chặng).
5. `ease_factor` giữ 2.5 và không bị thay đổi.

---

### US-5.2 · Trộn từ ôn vào bài
> P0 | 3 | Phase 3 | deps: US-5.1, US-7.3 | trace: FR-05, BR-02

**Là** người chơi, **tôi muốn** hệ thống tự trộn từ cần ôn vào bài, **để** không phải tự quản lý lịch ôn.

**Tiêu chí nghiệm thu**
1. `POST /api/lessons/start` chọn tối đa `review_cap_session` từ có `next_review_at <= now`, ưu tiên quá hạn lâu nhất, loại từ của bài này, chia ≤ 2/chặng.
2. Truy vấn dùng index `user_id+next_review_at`; p95 < 50 ms với 5.000 bản ghi/user (test dữ liệu giả).
3. Danh sách từ ôn được **chốt vào `lesson_session`** lúc tạo (reload không đổi).
4. Không có từ đến hạn → bài chỉ gồm từ mới, không lỗi.

---

### US-5.3 · Streak theo múi giờ + Khiên tự dùng + mốc thưởng
> P0 | 5 | Phase 2 | deps: US-0.4, US-0.7 | trace: BR-08, TS §4.4

**Là** người chơi, **tôi muốn** streak tính đúng theo múi giờ của tôi và Khiên tự cứu streak, **để** công bằng và dễ hiểu.

**Tiêu chí nghiệm thu**
1. Một **ngày lịch được tính streak khi có ≥ 1 bài hoàn thành** trong ngày đó; `effectiveStreak` và `onLessonCompleted` đúng TS §4.4; test bảng ≥ 25 ca: liên tiếp, cùng ngày (không đếm đôi), bỏ 1/2/3 ngày với 0/1/2 Khiên, qua nửa đêm ở UTC−8 và UTC+7.
2. Khiên bị trừ **khi hoàn thành bài** (không trừ khi chỉ xem); số Khiên trừ = số ngày bỏ lỡ.
3. Mốc 7/30/100 ngày cấp Xu qua sổ cái (`STREAK:{user}:{milestone}`), mỗi mốc một lần (không cấp lại khi streak đứt rồi đạt lại), **không** tính vào trần Xu/ngày.
4. `streak.longest` cập nhật đúng.

---

### US-5.4 · Nộp chặng/hoàn thành bài trong một transaction (điểm, Xu, level, quà)
> P0 | 8 | Phase 2 | deps: US-0.2, US-5.1, US-5.3, US-6.1, US-7.1, US-7.2, US-7.5 | trace: FR-02, NFR-03, TS §4.2

**Là** người chơi, **tôi muốn** kết quả của tôi được ghi nhận đầy đủ và không lặp, **để** XP/Xu/level/quà luôn đúng.

**Tiêu chí nghiệm thu**
1. Một transaction duy nhất cập nhật: `lesson_sessions` (kết quả chặng), `user_word_progress` (US-4.7/5.1), sổ cái Xu + `users.wallet` (đã áp trần Xu/ngày — US-7.5), `users.total_xp`, `level` (US-7.1) và **thưởng/quà lên level** (US-7.2); nếu là chặng 3: thêm streak, `stats.lessons_completed`, trạng thái `STAGES_DONE`, `stars/accuracy`.
2. Idempotent theo `STAGE:{user}:{session}:{stage}`: gọi trùng/đua nhau (2 request song song) chỉ ghi một lần — test song song 20 request đồng thời.
3. Lỗi giữa chừng → rollback toàn bộ, không có thưởng "nửa vời" (ví dụ có Xu mà chưa có XP).
4. XP/Xu tính từ `app_config`; phản hồi trả `{xp_gained, coins_gained, coins_capped, level_before, level_after, gifts[]}`.
5. Hoàn thành chặng 3 → có thể gọi `claim-chest`; chưa đủ 3 chặng → `claim-chest` bị từ chối.

---

### US-5.6 · [Làm sau] Cron gửi nhắc học (claim-trước-khi-gửi)
> P1 | 8 | Later | deps: US-0.9, US-5.7, US-1.7 | trace: FR-06, BR-17

**Là** người học, **tôi muốn** được nhắc đúng giờ nếu hôm nay chưa học xong, **để** không đứt chuỗi.

**Tiêu chí nghiệm thu**
1. `POST /api/cron/send-reminders` (Secret Header) chọn đúng đối tượng theo TS §12 theo từng timezone; xử lý theo lô, có giới hạn thời gian/lô.
2. **Claim trước khi gửi** bằng `findOneAndUpdate` điều kiện `last_notified_date != hôm nay`; chạy hai instance song song **không** gửi trùng (test đồng thời).
3. Không gửi khi: đã hoàn thành ngày, chưa tới giờ, quá giờ nhắc > 2 giờ, `reminder.enabled=false`, tài khoản đã xóa.
4. Tối đa **1 thông báo/user/ngày** qua mọi kênh; kết quả mỗi lần chạy được log (đã chọn/đã gửi/lỗi).
5. Ghi `reminder_sent {channel}`; click vào thông báo mở đúng ngày hiện tại và ghi `reminder_clicked`.

---

### US-5.7 · Bộ gửi Email (Push để sau)
> P1 | 3 | Phase 3 | deps: US-0.6 | trace: FR-06

**Là** Dev, **tôi muốn** một lớp gửi email ổn định, **để** các luồng như đặt lại mật khẩu dùng chung.

**Tiêu chí nghiệm thu**
1. Gửi email qua nhà cung cấp có gói miễn phí/rẻ (Resend/Brevo) với template (đặt lại mật khẩu; chỗ chừa cho xác minh, nhắc học); có liên kết hủy nhận thông báo cho email không thiết yếu.
2. Interface `Notifier` có adapter giả cho test; môi trường test/staging chỉ gửi tới địa chỉ cho phép.
3. Nội dung không chứa thông tin nhạy cảm; lỗi gửi được retry có giới hạn và ghi log.
4. Interface đã chừa kênh `PUSH` cho giai đoạn sau (chưa triển khai).

---

### US-5.8 · [Làm sau] Mẫu thông điệp nhập vai
> P1 | 2 | Later | deps: US-5.6 | trace: PRD §1.2, v2 §1.2

**Là** người học, **tôi muốn** thông báo như một nhiệm vụ, **để** tò mò mở app.

**Tiêu chí nghiệm thu**
1. Kho ≥ 10 mẫu thông điệp có biến `{topic}`, `{streak}`, `{words_left}`; chọn mẫu theo PRNG ổn định theo (user, ngày) để không lặp liên tục.
2. Streak = 0 dùng mẫu khác (không nhắc "đứt chuỗi" tiêu cực); độ dài tiêu đề ≤ 50 ký tự, nội dung ≤ 120.
3. Mẫu nằm trong i18n/`app_config` (sửa không cần deploy).

---

### US-5.9 · [Làm sau] Chế độ "Ôn nhanh" sau khi xong bài ngày
> P2 | 3 | Later | deps: US-5.2, US-4.2 | trace: Post-MVP

**Là** người học, **tôi muốn** ôn thêm các từ đến hạn khi còn thời gian, **để** nhớ chắc hơn.

**Tiêu chí nghiệm thu**
1. Có nút "Ôn nhanh" khi còn từ đến hạn sau khi xong ngày; vòng 10 câu từ các từ đó.
2. Đúng/sai cập nhật SRS bình thường; **không** cộng XP tuần và Xu.

---

### US-5.10 · Trải nghiệm Streak: dùng Khiên, đứt chuỗi, sắp đứt
> P1 | 3 | Phase 3 | deps: US-5.3, US-3.3 | trace: BR-08

**Là** người học, **tôi muốn** biết khi Khiên cứu streak hoặc streak sắp đứt, **để** không bị bất ngờ.

**Tiêu chí nghiệm thu**
1. Khi mở app sau khi bỏ ngày: nếu đủ Khiên → thông báo "Khiên sẽ cứu chuỗi N ngày khi bạn hoàn thành bài"; nếu không → modal an ủi + gợi ý bắt đầu lại (không tiêu cực).
2. Hiển thị nhắc "Hôm nay chưa chơi — chuỗi N ngày" trên HUD sau 18:00 giờ local (chỉ trong app, không gửi thông báo).
3. Ghi `streak_broken`, `shield_used`.

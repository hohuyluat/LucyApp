# EPIC-07 · Level & Tiến trình vô hạn *(thay thế Giải đấu tuần)*

**Mục tiêu:** người chơi chơi mãi: XP tăng → level tăng; **đạt level tối đa thì giữ nguyên mức đó** (vẫn kiếm Xu, vẫn chơi); mỗi lần lên level nhận thưởng/quà; vùng học (zone) mở khóa theo level; bài được chọn ngẫu nhiên từ kho dựng sẵn. **Không có reset hằng tuần.**
**Ưu tiên:** P0 · **Phase:** 1–2 · **Tham chiếu:** FR-09, BR-01, BR-04…BR-07, DEC-13, DEC-14, TS §4

---

### US-7.1 · Đường cong Level & áp dụng XP (có trần level)
> P0 | 5 | Phase 1 | deps: US-0.4, US-0.7 | trace: BR-05, DEC-13

**Là** người chơi, **tôi muốn** XP đổi thành level rõ ràng và dừng ở level tối đa, **để** biết mình đang ở đâu và khi nào "đạt đỉnh".

**Tiêu chí nghiệm thu**
1. Hàm thuần `levelFromXp(totalXp, curve)` và `xpProgress(...)` trong `game-engine`; mặc định `threshold(L) = 100·(L−1)·L/2`, `max_level = 30` (cấu hình ở `app_config.levels`).
2. `totalXp` vượt ngưỡng cuối → `level = max_level`, `xp_in_level` = đầy (thanh hiển thị "MAX"); `total_xp` vẫn tăng nhưng **không** sinh thêm level-up.
3. Test bảng ≥ 20 ca: biên mỗi ngưỡng, đúng ngưỡng, vượt nhiều level trong một lần cộng XP, đã MAX, đổi cấu hình (max_level 30 → 40 không làm user bị tụt level).
4. Danh hiệu theo dải level (ví dụ 1–5 "Tân binh" … 30 "Huyền thoại") nằm trong config.

---

### US-7.2 · Thưởng lên level & tặng vật phẩm
> P0 | 5 | Phase 2 | deps: US-7.1, US-6.1, US-6.13 | trace: BR-06, DEC-16

**Là** người chơi, **tôi muốn** mỗi lần lên level nhận Xu và đôi khi một vật phẩm, **để** có động lực chơi tiếp.

**Tiêu chí nghiệm thu**
1. `app_config.level_rewards`: `{level → {coins, items[sku]}}` (mặc định `coins = 10·level`; level 5/10/15/20/25/30 tặng vật phẩm — xem PRD §6).
2. Khi một lần nộp chặng làm `level` tăng từ a lên b, **mọi** level a+1…b đều được thưởng (không bỏ sót); mỗi level thưởng đúng **một lần** nhờ `LEVELUP:{user}:{level}` (Xu qua sổ cái, vật phẩm qua dịch vụ tặng vật phẩm).
3. Thưởng lên level **không** tính vào trần Xu/ngày.
4. Trả trong phản hồi `submit-stage`: danh sách level mới + quà để UI hiển thị.
5. Đã ở MAX: không có thưởng level thêm; test không cấp quà lặp khi chơi tiếp.

---

### US-7.3 · Vùng học (zone) mở khóa theo level & bộ chọn bài ngẫu nhiên
> P0 | 8 | Phase 2 | deps: US-7.1, US-2.6 | trace: BR-01, BR-07, DEC-14

**Là** người chơi, **tôi muốn** vào chơi một bài mà không phải nghĩ nên học gì, **để** chơi liền mạch và gặp nội dung đa dạng.

**Tiêu chí nghiệm thu**
1. `app_config.zones`: `{zone_id, name_vi, min_level}`; zone chưa đủ level hiển thị khóa + level yêu cầu.
2. `POST /api/lessons/start {zone?}`: nếu user còn phiên `IN_PROGRESS` (< 24 giờ) → trả lại phiên đó; ngược lại chọn bài **ngẫu nhiên có trọng số** trong các zone đã mở (và dải độ khó theo level/`toeic_target`): chưa chơi bao giờ × 3, càng lâu chưa chơi trọng số càng cao, loại 5 bài chơi gần nhất; tạo `lesson_session` với `seed`.
3. Bộ chọn xác định theo `seed` (cùng input → cùng bài) và có test thống kê: với 1.000 lần chọn không có bài nào bị chọn quá gấp đôi kỳ vọng; không bao giờ chọn bài chưa publish.
4. Kho nhỏ (ít bài hơn số cần loại): tự giảm số bài loại trừ, **không bao giờ** trả "hết bài".
5. Người chơi có thể chọn zone cụ thể hoặc "Ngẫu nhiên" (tất cả zone đã mở).

---

### US-7.4 · Giao diện Level/XP: thanh XP, modal lên level, trạng thái MAX
> P0 | 5 | Phase 2 | deps: US-3.3, US-7.2 | trace: BR-05, BR-06

**Là** người chơi, **tôi muốn** thấy tiến độ level và ăn mừng khi lên level, **để** cảm thấy tiến bộ.

**Tiêu chí nghiệm thu**
1. HUD hiển thị `Lv N` + thanh XP tới level kế; số XP tăng có hiệu ứng đếm.
2. Modal lên level (Cú ăn mừng) liệt kê Xu + vật phẩm nhận được, nút "Xem kho đồ"; nhiều level cùng lúc → hiển thị lần lượt.
3. Đạt MAX: thanh đầy, nhãn "MAX", danh hiệu cao nhất, thông điệp "Bạn đã đạt đỉnh — tiếp tục chơi để kiếm Xu và duy trì chuỗi"; không còn thông báo "còn X XP".
4. Reduced-motion: bỏ hiệu ứng, giữ thông tin.

---

### US-7.5 · Trần Xu mỗi ngày & chống cày
> P0 | 3 | Phase 1 | deps: US-0.7, US-6.1 | trace: BR-04, G-10

**Là** chủ sản phẩm, **tôi muốn** giới hạn lượng Xu kiếm mỗi ngày, **để** giá vật phẩm luôn có ý nghĩa dù người chơi chơi vô hạn.

**Tiêu chí nghiệm thu**
1. `app_config.economy.daily_coin_cap` (mặc định 200): tổng Xu từ học (chặng, rương bài) trong **ngày lịch theo múi giờ user**; phần vượt cap bị cắt (cấp phần còn lại, rồi 0); XP **không** bị cắt.
2. Bộ đếm `users.daily {date, coins_earned}` cập nhật **trong cùng transaction** với sổ cái; sang ngày mới tự đặt lại (kiểm ngày khi ghi).
3. Quà/thưởng level, quà tân thủ, mốc streak **không** tính vào cap.
4. UI hiển thị "Xu hôm nay: x/cap" và thông báo thân thiện khi chạm cap ("XP vẫn tăng!").
5. Test song song: 20 request nộp chặng đồng thời không vượt cap.

---

### US-7.6 · Bảng xếp hạng toàn thời gian *(tùy chọn)*
> P2 | 3 | Later | deps: US-7.1 | trace: FR-09

**Là** người chơi, **tôi muốn** xem Top người có `total_xp` cao nhất, **để** có chút cạnh tranh mà không có reset tuần.

**Tiêu chí nghiệm thu**
1. `GET /api/leaderboard` trả Top 50 theo `total_xp` (tên hiển thị, level, khung avatar) + hạng của người xem; không reset.
2. Không lộ PII; có thể tắt bằng cờ `leaderboard_enabled` (mặc định tắt).

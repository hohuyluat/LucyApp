# 06 — Kế hoạch mở rộng: từ game một người thành game nhiều người chơi online

> Bản đề xuất ngày 2026-12-07, **chưa được duyệt**. Các con số về sức chứa là mục tiêu thiết kế, phải đo bằng kiểm thử tải trước khi tin.

## 1. Mục tiêu

Người học vào chơi **cùng nhau, cùng lúc**, có lý do quay lại mỗi ngày, mà vẫn học được từ vựng và ngữ pháp. Mở rộng theo từng nấc người online đồng thời (CCU): **100 → 1.000 → 10.000**. Chỉ lên nấc mới khi nấc trước đạt chỉ số ở §6.

## 2. Hiện trạng (điểm xuất phát)

| Hạng mục | Hiện tại | Hệ quả khi đông người |
|---|---|---|
| Máy chủ | Một tiến trình Next.js + MongoDB | Chưa chịu được lỗi, chưa chia tải |
| Giới hạn tần suất | Lưu trong bộ nhớ (`server/ratelimit.ts`) | Phải chuyển sang kho chung trước khi chạy nhiều máy |
| Thời gian thực | Chưa có, chỉ HTTP | Cần thêm kênh WebSocket cho đấu trực tiếp |
| Chống gian lận | Server chấm lại, nhưng đề **kèm đáp án** gửi xuống trình duyệt | Chấp nhận được khi chơi một mình; **không được** dùng cho thi đấu |
| Sức chứa | Có công cụ đo (`load/`), chưa ghi lại kết quả nào | Chưa biết trần hiện tại |
| Nội dung | 2 bài chạy thử, 30 từ | Chơi vài lượt là hết mới. Đây là điểm nghẽn lớn nhất |

## 3. Chế độ chơi, theo thứ tự nên làm

| Đợt | Chế độ | Mô tả | Cần hạ tầng mới? | Cỡ việc |
|---|---|---|---|---|
| A | **Giải đấu hằng ngày** | Mỗi người một bộ đề riêng (cùng độ khó, cùng số câu), xếp hạng theo số câu đúng và combo trong ngày, tuần | Không | Nhỏ |
| A | **Đấu bóng ma** | Đua với bản ghi lượt chơi của người khác (thấy phi thuyền mờ của bạn bè). Vui như đối kháng dù không cần cùng online | Không | Nhỏ |
| B | **Trùm thế giới** ⭐ | Một con rồng khổng lồ, thanh máu chung cho cả server; mỗi câu đúng là một đòn. Mở theo giờ cố định, hạ được thì ai tham gia cũng có quà | Kênh đẩy một chiều + Redis | Vừa |
| C | **Đấu tay đôi 1v1** | Mỗi người một bộ câu riêng cùng độ khó, ai đúng và nhanh hơn thì đánh quái sang sân đối phương | Máy chủ game WebSocket | Lớn |
| C | **Phòng bạn bè 2–8 người** | Tạo phòng bằng mã, đua phi thuyền | Dùng chung máy chủ game | Vừa |
| D | **Sinh tồn 100 người** | Sai là bị loại, người cuối cùng thắng | Dùng chung máy chủ game | Vừa |
| D | **Bang hội và mùa giải** | Cộng điểm theo nhóm, vật phẩm theo mùa | Không đáng kể | Lớn |

⭐ **Trùm thế giới** hợp nhất với yêu cầu "càng đông càng tốt": càng nhiều người càng vui, không phải ghép cặp, mỗi người chỉ tốn rất ít băng thông, và vẫn hay khi mới có ít người (giảm máu trùm theo số người online).

**Nguyên tắc đề (chốt 2026-12-07):** không dùng chung bộ đề, mỗi người chơi một bộ ngẫu nhiên riêng; mỗi lượt ngắn (khoảng 10 câu), vui là chính, học lồng ghép.

## 4. Kiến trúc khi mở rộng

```
Trình duyệt ──► CDN (ảnh, JS)
     │
     ├─ HTTP ─────► Cân bằng tải ─► Next.js ×N (không giữ trạng thái)
     │                                   │
     └─ WebSocket ─► Máy chủ game ×M ────┤
                         │               │
                       Redis          MongoDB replica set
        (ghép trận, bảng xếp hạng,     (tài khoản, ví, kho đồ,
         máu trùm, giới hạn tần suất)   nội dung, kết quả)
```

Nguyên tắc giữ nguyên:
- Server là nguồn sự thật. Chế độ thi đấu **đẩy từng câu một, không gửi đáp án**, và tự bấm giờ.
- Thưởng vẫn đi qua `wallet.credit` / `grantItem` với `idempotency_key`.
- Máy chủ game chỉ giữ trận đang diễn ra; kết thúc trận mới ghi MongoDB.
- Không dùng AI. "Đối thủ ảo" khi vắng người là bản ghi bóng ma của người thật.

## 5. Sức chứa theo nấc

| Mục tiêu CCU | Cần có |
|---|---|
| 100 | Máy chủ hiện tại, đo tải và ghi số liệu, sao lưu và giám sát |
| 1.000 | ≥ 2 máy Next.js, Redis, MongoDB quản lý sẵn, CDN; có Trùm thế giới thì thêm kênh đẩy |
| 10.000 | Máy chủ game riêng, chia phòng theo máy, tự tăng giảm số máy, kiểm thử tải kịch bản đỉnh giờ trùm |

Chi phí hạ tầng cần báo giá theo nhà cung cấp trước khi chốt từng nấc.

## 6. Điều kiện lên nấc

Đo bằng KPI đã có (`kpi.ts`), ngưỡng theo PRD:
- Giữ chân ngày 1 ≥ 40%, ngày 7 ≥ 20% (mẫu ≥ 30 người).
- p95 API < 200 ms, lỗi < 0,5% ở mức tải gấp đôi đỉnh thực tế.
- `db:reconcile` 0 lệch.

Chưa đạt thì sửa game trước, chưa thêm người.

## 7. An toàn khi có người chơi khác

- Giai đoạn đầu **không có chat tự do**, chỉ biểu cảm có sẵn.
- Lọc tên hiển thị theo danh sách từ cấm, có nút báo cáo và công cụ khóa tài khoản.
- Bảng xếp hạng chỉ lộ tên hiển thị và level.
- Chống bot: giới hạn tốc độ trả lời tối thiểu, phát hiện chuỗi trả lời bất thường, không thưởng lớn cho chế độ dễ cày.
- Rà lại điều khoản và quyền riêng tư, nhất là với người dưới 16 tuổi.

## 8. Việc nên làm ngay

1. **Nội dung:** nâng từ 30 lên ít nhất 1.000 từ (EPIC-02). Không có bước này thì đông người cũng không giữ được.
2. **Đợt A:** giải đấu hằng ngày + bật bảng xếp hạng (cờ `leaderboard_enabled` đã có). Dùng lại gần hết game hiện tại.
3. **Mời 20–50 người chơi thử** (`docs/runbooks/beta-ops.md`), đo giữ chân.
4. Đạt ngưỡng thì làm **Trùm thế giới**.

## 9. Cần bạn quyết

- Chế độ muốn làm đầu tiên.
- Đối tượng chính: học sinh, sinh viên hay người đi làm.
- Ngân sách hạ tầng hằng tháng chấp nhận được.

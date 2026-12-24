# 08 — Thế giới sống

Lucy sống trong thị trấn: có ngày đêm, thời tiết, cư dân đi làm, nhà riêng. Mỗi đồ vật, hành động và câu chuyện đều là tiếng Anh học được. Tắt cả phần này: `pnpm --filter web ops flag life_enabled false`.

## 1. Luật (thuần, ở `packages/game-engine/src/life.ts`)
- **Giờ**: một ngày game = 24 phút thật, mọi người chơi thấy cùng một giờ (theo giờ server).
- **Thời tiết**: quang, mây, mưa, gió; suy ra từ thời gian, không lưu.
- **Cư dân** (`NPCS`): mỗi người có nơi làm và lịch riêng; `npcSlot(npc, now)` cho biết đang ở đâu.
- **Sức khỏe của Lucy**: năng lượng, no bụng, sạch sẽ, niềm vui; giảm dần theo thời gian, tăng khi sinh hoạt (`LIFE_ACTS`). Vui thì hội thoại và đề nhanh được thêm XP. Không có hình phạt.

## 2. Vòng chơi
1. **Chạm** đồ vật hoặc làm một việc → thẻ từ (nghĩa, phiên âm, câu ví dụ), từ vào lịch ôn và vào các game trong khu Giải trí.
2. **Nói chuyện**: cư dân nói, người chơi thấy ý bằng tiếng Việt và chọn đúng câu tiếng Anh.
3. **Đề nhanh** của phòng: điền từ, nhìn ảnh, chọn câu hợp đoạn văn, nghĩa của từ.
4. **Nhiệm vụ của phòng**: đọc, chạm từ, nói chuyện, làm đề → con dấu + Xu. Đủ mọi con dấu → cúp bày trong nhà.
5. **Việc hôm nay** → Xu. **Nhà Lucy** (`/house`): sinh hoạt, mua và bày đồ (slot `ROOM_*`).

Server (`src/server/life.ts`) dựng đề, chấm lại, trả thưởng; số lượt có thưởng mỗi ngày và mọi mức thưởng ở `app_config.life`. Dữ liệu: `life_states` (mỗi người một bản ghi), `life_runs` (từng lượt nói chuyện/đề).

## 3. Cảnh 3D
| Phần | File |
|---|---|
| Trời, mưa, gió | `three/Weather.tsx`, `dayLook` trong `layout.ts` |
| Cư dân: dáng / đi lại | `three/Animal.tsx` / `Folk.tsx` (`stepBody` thuần, có test) |
| Vật chạm được | `three/Touch.tsx` |
| Lucy và chủ phòng trong phòng | `three/RoomStage.tsx` |
| Nhà Lucy | `three/HouseRoom.tsx`, `(app)/house/page.tsx` |
| Bảng HTML dùng chung 2D và 3D | `components/life/` |

Thêm đồ vật mới: thêm từ vào `content/world/plan.json`, chạy `world:build`, rồi bọc vật bằng `<Touch w="từ">`.

## 4. Nguồn nội dung (không dùng AI)
- Nghĩa, phiên âm: Wiktionary tiếng Việt. Câu ví dụ và lời thoại: Tatoeba, Wikivoyage. Kịch bản chỉ **ghép** các câu có sẵn; `content/world/plan.json` lưu cách ghép.
- Đề nhanh: dựng bằng luật từ bài báo và ảnh của phòng. Nhiễu phải là dạng từ có thật trong kho.
- Danh sách nguồn hiện ở `/sources`.

## 5. Bản dịch bài báo
Phải do người dịch.
```
pnpm --filter web content translate-export             # → content/inputs/article-vi.csv
# người dịch điền cột vi và translator
pnpm --filter web content translate-import && pnpm build
```
Bài dịch thiếu đoạn, thiếu tên người dịch hoặc câu gốc đã đổi sẽ bị từ chối. Bài có bản dịch hiện nút "Hiện nghĩa".

## 6. Bài học chấm điểm của các vùng
`content import-zones` xếp từ vào vùng theo mức độ hay đi cùng từ của vùng trong kho câu Tatoeba, rồi nạp dạng **bản nháp**. Người duyệt đọc ở `/admin/lessons` rồi mới phát hành: máy xếp theo thống kê nên có từ lệch chủ đề hoặc nghĩa chưa hợp.

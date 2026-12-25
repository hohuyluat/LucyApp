# 08 — Thế giới sống

> Cập nhật 2026-12-25.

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
5. **Việc hôm nay** → Xu. **Nhà Lucy** (`/house`): sinh hoạt, ra lệnh bằng tiếng Anh (mục 7), mua và bày đồ (slot `ROOM_*`).

Server (`src/server/life.ts`) dựng đề, chấm lại, trả thưởng; số lượt có thưởng mỗi ngày và mọi mức thưởng ở `app_config.life`. Dữ liệu: `life_states` (mỗi người một bản ghi), `life_runs` (từng lượt nói chuyện/đề).

## 3. Cảnh 3D
| Phần | File |
|---|---|
| Trời, mưa, gió | `three/Weather.tsx`, `dayLook` trong `layout.ts` |
| Lucy và cư dân đều là người: số đo / thân và cử động | `three/figure.ts` / `Person.tsx` (cách thêm người: [07-world-3d.md](07-world-3d.md) mục 4) |
| Tóc, quần áo, ngoại hình từng người | `three/Hair.tsx`, `Clothes.tsx`, `people.ts` (`LOOKS`) |
| Đồ mua ở cửa hàng, thú cưng | `three/Wear.tsx` |
| Dáng và nét mặt theo việc đang làm / vẽ mặt | `three/acting.ts` (thuần, có test) / `Face.tsx` |
| Cư dân đi lại, đứng nói chuyện | `three/Folk.tsx` (`stepBody` thuần, có test) |
| Vật chạm được | `three/Touch.tsx` |
| Lucy và chủ phòng trong phòng | `three/RoomStage.tsx` |
| Nhà Lucy: phòng / đồ đạc / Lucy trong nhà | `three/HouseRoom.tsx` / `HouseSet.tsx` / `HouseActor.tsx`, trang `(app)/house/page.tsx` |
| Nhà Lucy: chỗ đứng, chỗ ngồi, góc máy | `three/house-plan.ts` (thuần, có test) |
| Món ăn, đồ cầm tay | `three/Foods.tsx`, `Tools.tsx` |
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

## 7. Ra lệnh cho Lucy trong nhà
Người chơi gõ hoặc ghép thẻ từ thành câu tiếng Anh ("Open the fridge", "Sit down and turn on the TV"), Lucy làm theo và trả lời. Không có nhận giọng nói, vì dịch vụ nhận giọng nói là AI. Nút câu mẫu và thẻ từ dùng được cả khi không có 3D (`components/life/House2D.tsx`).

**Luật** ở `packages/game-engine/src/home.ts` (thuần, có test):
- `COMMANDS`: 235 câu, sinh từ bảng `RULES`.
- `parseCommands`: hiểu câu theo ý chứ không so từng chữ, tối đa 3 việc trong một câu. Sai chính tả nhẹ, thiếu mạo từ, thiếu viết hoa thì vẫn hiểu và chỉ ra cách viết đúng.
- `doCommand`: làm một việc, trả trạng thái mới của nhà. Việc cần làm trước thì Lucy **nói ra câu cần nói** (`need`), không tự làm thay: muốn lấy sữa phải bảo mở tủ lạnh trước.
- `feelingOf`: cảm xúc của Lucy theo sức khỏe và việc đang làm.
- `buildOrders`, `gradeOrder`: thử thách nhìn nghĩa tiếng Việt, viết câu lệnh. Sai động từ hoặc giới từ là sai; gõ nhầm một chữ hay quên mạo từ thì không trừ.

**Server** (`src/server/life.ts`): `POST /api/life/command` (60 lần/phút) tự hiểu lại câu rồi mới áp tác dụng lên sức khỏe Lucy, không cộng và không trừ Xu. Thử thách (`ORDERS`) đi qua `lifeStart`/`lifeFinish`, server chấm lại; số câu ở `app_config.life.order_questions`.

**Client**: `lib/use-lucy.ts` (câu đang nói, gợi ý, gọi server), `lib/home-store.ts` (hàng đợi việc; trạng thái nhà chỉ giữ trong phiên, không lưu DB), `lib/say-vi.ts` (nghĩa tiếng Việt), `components/life/Command.tsx` và `Orders.tsx` (bảng HTML), `lib/foley.ts` (tiếng động tổng hợp bằng WebAudio, không có file âm thanh).

**Ti vi** chiếu ba clip thật, danh sách và ghi công ở `lib/tv.ts`, dựng bằng `pnpm --filter web tv:build` (cần `ffmpeg`, `unzip`) ra `public/tv/`:

| Kênh | Clip | Giấy phép |
|---|---|---|
| Hoạt hình | Big Buck Bunny, Blender Foundation | CC BY 3.0, **bắt buộc ghi công** |
| Bài học | English in a Minute, VOA Learning English | Phạm vi công cộng |
| Trái Đất | Hình quay từ trạm ISS, NASA | Phạm vi công cộng, không có tiếng |

Ghi công hiện ngay dưới bảng khi ti vi bật (`TvCredit`) và ở `/sources` (`lib/scene-credits.ts`). Đổi clip thì sửa cả script, `tv.ts` và chạy lại.

### Thêm một câu lệnh
| Bước | Sửa ở đâu | Test bắt lỗi |
|---|---|---|
| 1. Câu và tác dụng | `home.ts`: một dòng trong `RULES`, một `case` trong `doCommand` | `game-engine/test/home.test.ts`: câu không tự hiểu, trùng câu khác, không làm được theo gợi ý |
| 2. Nghĩa tiếng Việt | `vi.json`: `life.cmd.<ID>`, `life.noun.<đồ vật>` | `web/test/say-vi.test.ts` |
| 3. Nhóm nút câu mẫu | `GROUPS` trong `Command.tsx` | `say-vi.test.ts`: câu chưa thuộc nhóm nào |
| 4. Từ mới trong câu | `content/world/plan.json`, chạy `world:build` | `web/test/life.test.ts` |
| 5. Dáng, thời lượng (nếu là động tác mới) | `acting.ts` | `web/test/acting.test.ts` (thêm tên động tác vào danh sách trong test) |
| 6. Chỗ đứng, chỗ ngồi (nếu là đồ vật mới) | `MARKS`/`SEATS` ở `house-plan.ts`, vật 3D ở `HouseSet.tsx` | `web/test/house-plan.test.ts` |
| 7. Tiếng động (nếu có) | `lib/use-house-sound.ts` | không có |

## Bổ sung 2026-12-25: tự hỏi, tình huống ngoài phố, trò chơi dân gian, nhân vật và tông màu
- **Hiểu câu ghép**: `matcher()` và `tilesOf()` ở `packages/game-engine/src/chat.ts` dùng chung cho mọi nơi ghép từ. Thêm câu mới thì thêm vào danh sách, thẻ từ tự có.
- **Tự hỏi cư dân**: `chat.ts` (câu hỏi, câu trả lời viết tay theo từng người), giao diện `components/life/Chat.tsx`. Không tính Xu.
- **Tình huống ngoài phố**: `street.ts` (8 tình huống, 4 bước, có câu bẫy kèm lý do), giao diện `components/life/Street.tsx`. Lượt chơi là `life_runs.kind = "STREET"`; server chấm lại câu ĐẦU TIÊN của mỗi bước, chung hạn mức thưởng với hội thoại.
- **Trò chơi dân gian** (`/folk`): `folk.ts` (luật ô ăn quan, máy đi, oẳn tù tì). Chạy ở máy khách, không trả Xu; muốn trả thưởng thì phải để server chơi lại ván.
- **Nhân vật và tông màu**: `packages/schemas/src/style.ts`, `apps/web/src/lib/style.ts`.

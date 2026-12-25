# 07 — Lucy là game 3D

> Cập nhật 2026-12-25. Đời sống trong thị trấn (ngày đêm, cư dân, hội thoại, nhiệm vụ) ở [08-living-world.md](08-living-world.md). 3D chỉ là **lớp hiển thị**: chọn bài, chấm điểm, Xu, vật phẩm không đổi và vẫn do server quyết định. Không còn nút đổi 2D/3D: cả app chạy trong thế giới 3D, bản 2D chỉ là dự phòng.

## 1. Các màn
| Màn | Cảnh | File |
|---|---|---|
| Trang chủ | Thị trấn phủ kín màn hình, góc nhìn thứ ba: đi, nhảy, nấm bật, đài phun nước, lửa trại theo streak, ngày đêm và thời tiết, cư dân đi lại, đồi núi và hồ xung quanh. Vùng học, cửa hàng, nhà Lucy, khu giải trí là các tòa nhà | `three/Town.tsx`, `Buildings.tsx`, `Nature.tsx`, `Street.tsx`, `layout.ts` |
| Nhà Lucy (`/house`) | Phòng mở mặt trước, nhìn ra vườn. Ra lệnh bằng tiếng Anh thì Lucy đi lại, ngồi, ăn, xem ti vi thật ([08-living-world.md](08-living-world.md) mục 7) | `three/HouseRoom.tsx`, `HouseSet.tsx`, `HouseActor.tsx`, `Yard.tsx` |
| Bài học | Lucy đi trên đường, mỗi câu là một cổng: đúng thì mở và đi qua, xong bài mở rương. Đáp án, thẻ từ, khối chữ là khối 3D | `three/LessonWorld.tsx`, `Blocks.tsx` |
| Cửa hàng, Kho đồ, Giải trí, Hồ sơ | Bục trưng bày xoay được; thử đồ lên Lucy trước khi mua (`lib/wearables.ts`) | `three/Showroom.tsx`, `Backdrop.tsx` |
| Không gian chủ đề (`/zone/<ID>`) | Bấm vào tòa nhà nào thì vào căn phòng của chủ đề đó: đồ đạc theo chủ đề, ảnh thật treo tường, bảng tin, vòng thẻ từ, bảng phấn ngữ pháp. Đổi tab thì Lucy và máy quay đi tới đúng góc | `three/ZoneRoom.tsx`, `RoomProps.tsx`, `(app)/zone/[id]/page.tsx` |
| Bắn trứng rồng | Lucy cưỡi rồng mẹ bay qua các đảo, khè lửa vào trứng mang đúng từ, rồng con nở và bay theo | `three/DragonRide.tsx`, `Dragon.tsx`, `arcade/useEggs.ts` |
| Giao hàng tốc hành | Lái xe quanh thị trấn, giao kiện tới nhà có đúng từ, tránh đàn vịt | `three/Delivery.tsx`, `arcade/delivery.ts` |
| Leo cây đậu thần | Nhảy lên bệ mang đúng từ để leo tới lâu đài | `three/Beanstalk.tsx`, `arcade/useQuest.ts` |
| Vượt chướng ngại | Chạy 3 làn | `three/Runner3D.tsx`, `arcade/useRunner.ts` |

**Điều khiển thị trấn**: chạm đất để đi, chạm nhà hoặc nút vùng để tới và vào; kéo để xoay, cuộn để phóng; WASD/mũi tên, Space để nhảy, Enter để vào; điện thoại có cần gạt và nút nhảy.

**Khối đáp án**: nút HTML thật có `data-b3`; `Blocks.tsx` đọc vị trí của nút mỗi khung hình rồi vẽ khối 3D phía sau. Nhờ vậy trình đọc màn hình, bàn phím và test vẫn dùng nút như cũ. Khối vẽ sau cùng và xóa độ sâu trước, nên cảnh không che được.

## 2. Khi nào dùng 2D
Quy tắc ở `lib/view3d.ts` (`decideView`): dùng 2D khi cờ `world3d_enabled` tắt, bật "Giảm hiệu ứng", hệ điều hành giảm chuyển động, không có WebGL2, hoặc người chơi bật "Đồ họa nhẹ (2D)" ở Hồ sơ (nhớ theo thiết bị). Còn lại là 3D.

WebGL hỏng giữa chừng → tự về 2D. Máy chậm → tự hạ chất lượng (mục 5), ở thị trấn vẫn chậm thì gợi ý đồ họa nhẹ. Tắt cho mọi người: `pnpm --filter web ops flag world3d_enabled false`.

## 3. Cách dựng cảnh
**Chất liệu** ở `three/look.ts`, dùng chung cho mọi cảnh:
- `mat(color, glow, opacity, kind)`: màu cộng loại bề mặt (`wood`, `fabric`, `plaster`, `metal`, `glass`, `grass`, `brick`…). Mỗi tổ hợp tạo một lần rồi dùng chung. Bỏ trống `kind` thì đoán theo màu.
- Vân lấy từ 15 ảnh chụp thật (`TEXTURES`, file ở `public/tex`), phủ theo ba hướng nên khối nào cũng dùng được, không cần UV.
- Dựng lại ảnh: `pnpm --filter web tex:build` (`scripts/tex-build.mjs`). Nguồn: Poly Haven (CC0), quả địa cầu là Blue Marble của NASA; tất cả khoảng 0,7 MB. Đổi nguồn thì sửa cả `lib/scene-credits.ts`.

**Khối hình**
| Cần gì | Dùng |
|---|---|
| Khối cơ bản, đèn, bóng, khung cảnh `View` | `parts.tsx` |
| Vật tĩnh nhiều khối: gộp thành một, bớt lệnh vẽ | `<Solid id parts>` ở `Solid.tsx`; hai bộ khác nhau phải khác `id` |
| Trời, hào quang, tia sáng | `kit.tsx` |
| Cây, cỏ, hoa, đá, mây, nước, núi, mặt đất | `Nature.tsx` |
| Ghế, đèn đường, đài phun, nấm | `Street.tsx` |
| Vườn quanh phòng mở mặt trước | `Yard.tsx` |
| Mặt tiền từng vùng (`DESIGN`; thiếu thì dùng ngôi nhà mặc định) | `Buildings.tsx` |
| Chỗ đặt nhà, va chạm, máy quay, màu trời theo giờ (thuần, có test) | `layout.ts` |

**Ba mức hình** (`useTier()` ở `look.ts`): 2 = máy tính; 1 = điện thoại (bóng nhẹ hơn); 0 = máy không có GPU hoặc từ 2 nhân trở xuống (không đổ bóng, bớt cỏ). Cảnh mới phải chạy được ở cả ba mức.

**Quy ước**
- Three.js chỉ được nạp qua `dynamic()`/`import()`; file mà trang import trực tiếp (`SceneBoundary`, `Backdrop`, `view3d`, `stage3d`, `wearables`) không được import `three`.
- Màu và vân lấy qua `mat()`; thiếu loại bề mặt thì thêm vào `LOOKS` ở `look.ts`. Chỉ viết vật liệu riêng khi cần hiệu ứng mà `mat()` không có (trời, nước, mặt người, tóc).
- Bóng đổ là thật (đèn `Sun`): vật to đặt `castShadow`/`receiveShadow`, vật nhỏ thì thôi.
- Trời vẽ sau mọi vật đặc và nằm ở độ sâu xa nhất, để không tô phần bị che. Vật trong suốt mới phải xếp `renderOrder` theo `Sky`.
- Vật lặp nhiều dùng `InstancedMesh` hoặc `Many`.
- Không dùng model GLB: texture nhúng, Draco và KTX2 vướng CSP hiện tại. Ảnh lấy ngoài phải ghi giấy phép.
- Mọi thao tác phải có nút HTML tương đương; chữ đặt thẳng trên cảnh phải có nền riêng để đọc được.

## 4. Nhân vật người
Lucy, mẹ và mọi cư dân dùng chung một khung người, chỉ khác dữ liệu ngoại hình.

- **Số đo** ở `three/figure.ts`: chân ở y = 0, mặt hướng +z, cao khoảng 1,85 kể cả tóc, đầu to và tay chân ngắn. `headAt(x, y, z, grow)` và `torsoAt(…)` trả điểm trên mặt đầu và thân, `grow` là độ phồng ra ngoài. Tóc, mũ, áo phải dựng từ hai hàm này cùng các hằng `SHOULDER`, `UPPER`, `HIP`…, để khi đổi số đo thì mọi thứ vẫn khớp.
- **Cử động** ở `three/Person.tsx`: đọc `motion` mỗi khung hình (không render lại React). Dáng và nét mặt theo việc đang làm lấy từ `acting.ts`.
- **Mặt** ở `three/Face.tsx`: mắt, lông mày, má hồng, miệng vẽ bằng shader ngay trên mặt nên chỉ tốn một lệnh vẽ; `setFace` đổi nét mặt theo dáng.
- **Ngoại hình** từng người ở `three/people.ts` (`LOOKS`): màu da, tóc, mắt, bộ đồ, kính, râu, chiều cao.

| Muốn thêm | Làm |
|---|---|
| Kiểu tóc | Tên vào `HairStyle` (`figure.ts`), hình vào `Hair.tsx`. Có `hat` thì ép sát đỉnh đầu để mũ không bị tóc xuyên qua |
| Bộ đồ | Tên vào `OutfitId` (`figure.ts`), từng mảnh theo `slot` (`torso`, `upper`, `fore`, `thigh`, `shin`, `foot`, `head`) vào `SUITS` ở `Clothes.tsx` |
| Cư dân | Lịch và nơi làm vào `NPCS` (`packages/game-engine/src/life.ts`), ngoại hình vào `LOOKS` cùng `id` (`people.ts`) |
| Đồ mặc bán ở cửa hàng, thú cưng | Hình vào `WEAR` hoặc `PETS` (`Wear.tsx`), áo có tay thêm `SLEEVES`; mã vào `TRY_ON` (`lib/wearables.ts`); `test/world3d.test.ts` bắt nếu lệch |

Thị trấn có khoảng 10 người cùng lúc: mỗi người nên dưới 45 lệnh vẽ và 35.000 tam giác (mức đặt ra khi làm, chưa có test chặn).

## 5. Test và tốc độ
- Playwright mặc định vẽ WebGL bằng CPU, chạy song song nhiều mảnh sẽ quá tải và timeout. Máy Linux có GPU: đặt `E2E_GPU=1`.
- `PerfGuard` (`parts.tsx`) đo mỗi 2 giây: dưới 32 hình/giây thì hạ dần độ nét và mức hình; hạ hết mà vẫn dưới 18 thì thị trấn gợi ý đồ họa nhẹ.
- Thị trấn, 1440×900, Intel UHD 770: khoảng 57–62 hình/giây **trước khi đổi sang nhân vật người**.
- Sau khi đổi nhân vật: xem báo cáo đo mới nhất.
- **Chưa đo trên điện thoại thật.**

## 6. Nội dung của không gian chủ đề
Nằm trong `apps/web/src/content/topics.json` (ảnh ở `public/topics/`), phục vụ qua `GET /api/zones/<zone>`; vùng có bài học thì ghép thêm từ và câu của bài học. Không dùng AI để tạo nội dung:
- **Bài báo**: nguyên văn các đoạn của Simple English Wikipedia (CC BY-SA 4.0), chỉ gộp dấu cách thừa.
- **Từ vựng**: các từ mà bài viết đó gắn liên kết; nghĩa tiếng Việt và phiên âm lấy từ Wiktionary, chỉ loại bớt từ lệch nghĩa chứ không tự sửa nghĩa.
- **Ngữ pháp**: câu trong bài báo khớp với `GRAMMAR_RULES` của kho nội dung.
- **Ảnh**: Wikimedia Commons, chỉ CC0/PD/CC BY/CC BY-SA.

Mỗi mẩu có tác giả, giấy phép và liên kết, hiện ngay tại chỗ và ở trang `/sources`. `test/topics.test.ts` kiểm tra giấy phép, ảnh tồn tại, và mọi từ/câu ví dụ đều có trong bài. **Cần người duyệt nội dung trước khi phát hành.**

## 7. Chưa làm
Bản dịch tiếng Việt cho bài báo (đã có công cụ nhập, chờ người dịch); duyệt và phát hành bài học nháp của các vùng; bối cảnh game chạy theo vùng.

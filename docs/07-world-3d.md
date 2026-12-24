# 07 — Lucy là game 3D

> Cập nhật 2026-12-24. Đời sống trong thị trấn (ngày đêm, cư dân, hội thoại, nhiệm vụ) ở [08-living-world.md](08-living-world.md). 3D chỉ là **lớp hiển thị**: chọn bài, chấm điểm, Xu, vật phẩm không đổi và vẫn do server quyết định. Không còn nút đổi 2D/3D: cả app chạy trong thế giới 3D, bản 2D chỉ là dự phòng.

## 1. Các màn
| Màn | Cảnh | File |
|---|---|---|
| Trang chủ | Thị trấn phủ kín màn hình, góc nhìn thứ ba: đi, nhảy, nấm bật, đài phun nước, lửa trại theo streak, ngày đêm và thời tiết, cư dân đi lại. Vùng học, cửa hàng, nhà Lucy (`/house`), khu giải trí là các tòa nhà | `three/Town.tsx`, `Buildings.tsx`, `Env.tsx` |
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

WebGL hỏng giữa chừng → tự về 2D. Máy chậm → tự giảm độ nét, ở thị trấn vẫn chậm thì gợi ý đồ họa nhẹ. Tắt cho mọi người: `pnpm --filter web ops flag world3d_enabled false`.

## 3. Quy ước khi thêm cảnh 3D
- Three.js chỉ được nạp qua `dynamic()`/`import()`; file mà trang import trực tiếp (`SceneBoundary`, `Backdrop`, `view3d`, `stage3d`, `wearables`) không được import `three`.
- Dựng bằng khối cơ bản trong `parts.tsx` (vật liệu toon, viền `Ink`). Model GLB có texture nhúng, Draco hoặc KTX2 sẽ vướng CSP hiện tại; model lấy ngoài phải ghi giấy phép.
- Mọi thao tác phải có nút HTML tương đương; chữ đặt thẳng trên cảnh phải có nền riêng để đọc được.
- Vật lặp nhiều dùng `InstancedMesh`; không dùng shadow map.
- Vùng mới thêm vào `DESIGN` ở `Buildings.tsx`; thiếu thì dùng ngôi nhà mặc định.

Phong cách (toon, viền mực, đảo bay) tham khảo hocphat.delegora.io.vn và repo TuPK/cham-de-ngo-3d. Repo đó không có giấy phép nên không chép code hay tài nguyên nào.

## 4. Test và tốc độ
- Playwright mặc định vẽ WebGL bằng CPU, chạy song song nhiều mảnh sẽ quá tải và timeout. Máy Linux có GPU: đặt `E2E_GPU=1`.
- Đo ở 1360×800, Intel UHD 770: thị trấn, bài học, cửa hàng đều 60 fps (270 / 124 / 108 lệnh vẽ mỗi khung hình).
- **Chưa đo trên điện thoại thật.**

## 5. Nội dung của không gian chủ đề
Nằm trong `apps/web/src/content/topics.json` (ảnh ở `public/topics/`), phục vụ qua `GET /api/zones/<zone>`; vùng có bài học thì ghép thêm từ và câu của bài học. Không dùng AI để tạo nội dung:
- **Bài báo**: nguyên văn các đoạn của Simple English Wikipedia (CC BY-SA 4.0), chỉ gộp dấu cách thừa.
- **Từ vựng**: các từ mà bài viết đó gắn liên kết; nghĩa tiếng Việt và phiên âm lấy từ Wiktionary, chỉ loại bớt từ lệch nghĩa chứ không tự sửa nghĩa.
- **Ngữ pháp**: câu trong bài báo khớp với `GRAMMAR_RULES` của kho nội dung.
- **Ảnh**: Wikimedia Commons, chỉ CC0/PD/CC BY/CC BY-SA.

Mỗi mẩu có tác giả, giấy phép và liên kết, hiện ngay tại chỗ và ở trang `/sources`. `test/topics.test.ts` kiểm tra giấy phép, ảnh tồn tại, và mọi từ/câu ví dụ đều có trong bài. **Cần người duyệt nội dung trước khi phát hành.**

## 6. Chưa làm
Bản dịch tiếng Việt cho bài báo (đã có công cụ nhập, chờ người dịch); duyệt và phát hành bài học nháp của các vùng; bối cảnh game chạy theo vùng.

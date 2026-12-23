# 07 — Thị trấn Lucy và game 3D

> Đợt 1 làm ngày 2026-12-23. 3D chỉ là **lớp hiển thị**: chọn bài, chấm điểm, Xu, vật phẩm không đổi và vẫn do server quyết định.

## 1. Đã có (đợt 1)
- **Thị trấn** ở trang chủ: mỗi vùng học là một tòa nhà, xếp theo level mở khóa. Vùng mở → vào bài qua `/api/lessons/start`; vùng khóa → nhà xám có rào; vùng chưa có bài → công trường. Cửa sổ sáng dần theo số bài đã học.
- **Điều khiển**: chạm đất để đi, chạm nhà hoặc nút vùng để tới và vào học; bàn phím WASD/mũi tên + Enter khi khung cảnh đang được chọn.
- **Vượt chướng ngại 3D**: camera sau lưng, 3 làn. Luật nằm ở `useRunner.ts`, HUD/nút ở `RunnerHud.tsx`, dùng chung với bản 2D.
- Cú mặc đồ và dắt thú cưng đang trang bị. Khung avatar (`FRAME_*`) chỉ hiện ở bản 2D.

## 2. Khi nào dùng 2D
Quy tắc ở `lib/view3d.ts` (`decideView`):

| Điều kiện | Kết quả |
|---|---|
| Cờ `world3d_enabled` tắt, bật "Giảm hiệu ứng", hệ điều hành giảm chuyển động, hoặc không có WebGL2 | Luôn 2D, ẩn nút đổi |
| Người chơi đã chọn 2D/3D | Theo lựa chọn (nhớ theo thiết bị) |
| Chưa chọn, máy ≤ 2 nhân hoặc ≤ 2 GB RAM | 2D |
| Còn lại | 3D |

WebGL hỏng giữa chừng → tự về 2D. Máy chậm → tự giảm độ nét, vẫn chậm thì gợi ý chuyển 2D (chỉ ở thị trấn). Tắt cho mọi người: `pnpm --filter web ops flag world3d_enabled false`.

## 3. Quy ước khi thêm cảnh 3D
- Three.js chỉ được nạp qua `dynamic()`/`import()`; file mà trang chính import trực tiếp (`SceneBoundary`, `ViewToggle`, `view3d`) không được import `three`.
- Dựng bằng khối cơ bản trong `parts.tsx`. Model GLB có texture nhúng, Draco hoặc KTX2 sẽ vướng CSP hiện tại; model lấy ngoài phải ghi giấy phép.
- Mọi thao tác phải có nút HTML tương đương; chữ trong cảnh chỉ để trang trí.
- Vật lặp nhiều dùng `InstancedMesh`; không dùng shadow map.
- Vùng mới thêm vào `DESIGN` ở `Buildings.tsx`; thiếu thì dùng ngôi nhà mặc định.

## 4. Chưa làm
- **Đo trên điện thoại thật.** Test tự động chạy WebGL bằng CPU nên không nói lên tốc độ thật.
- Đợt 2: Bắn trứng 3D, ngày/đêm, lửa trại streak, bối cảnh game chạy theo vùng.
- Đợt 3: game Giao hàng trong thị trấn (loại game mới ở engine + server).
- Đợt 4: câu đố trong bài học ở dạng 3D (ghép câu, xếp chữ, chọn hình, hội thoại).

# Ngân sách hiệu năng (US-10.3)

## Cấu hình
`lighthouserc.json` (gốc repo): chạy trên `/`, `/terms`, `/offline` ×3 lần, preset desktop. Ngưỡng chặn (error): performance ≥ 0,85, accessibility ≥ 0,95, tổng byte ≤ 1 MB, LCP ≤ 2,5 s, CLS ≤ 0,1.
Chạy: `pnpm build && pnpm --filter web start` (cổng 3100), rồi `npx @lhci/cli autorun`.

## Chưa làm / chưa đo (nói rõ)
- Tiêu chí gốc là **"JS ban đầu ≤ 250 KB gzip"** và **LCP ≤ 2,5 s trên 4G giả lập** (mobile): cấu hình hiện đo desktop; cần thêm một lần chạy mobile (`preset: "perf"` + throttling) và assertion `resource-summary:script:size`. Việc này **chưa làm**.
- **Chưa có số đo Lighthouse nào được ghi lại** trong môi trường dựng dự án (xem mục "Kết quả" bên dưới — để trống tới khi chạy).
- **Test thiết bị thật** (≥ 2 Android tầm trung/thấp + 1 iPhone cũ, ~60 fps): **chưa làm được** — cần thiết bị. Cơ chế dự phòng đã có: cài đặt "Giảm hiệu ứng" tắt hoạt ảnh/pháo hoa; cảnh 3D tự đoán máy yếu và tự hạ chất lượng khi chậm (`07-world-3d.md` mục 3 và 5).
- Lottie/Rive/Framer Motion: **không được dùng**; hiệu ứng giao diện là CSS thuần + SVG; cảnh 3D tải riêng (xem cuối mục dưới).

## Kích thước build hiện tại
Lấy từ `pnpm build` (cột "First Load JS"); dán vào đây mỗi lần phát hành:

| Route | First Load JS (build gần nhất) |
|---|---|
| dùng chung mọi route | 103 kB |
| `/` | 144 kB |
| `/arcade` | 152 kB |
| `/profile` | 127 kB |
| `/shop`, `/inventory` | 125–126 kB |
| trang pháp lý | 103 kB |

Đo ngày 2026-12-23. Đây là số Next in ra (đã nén), thấp hơn ngưỡng 250 KB; chưa có assertion tự động chặn khi vượt.

Gói 3D (Three.js + React Three Fiber + cảnh) tải riêng khi mở thị trấn hoặc game chạy 3D: ~260 KB gzip (đo 2026-12-23, trước khi làm lại đồ họa và nhân vật; cần đo lại), không nằm trong các số trên. Ngoài ra còn ảnh chất liệu ở `public/tex` (tổng khoảng 0,7 MB) và clip ti vi trong nhà Lucy (0,2–1 MB mỗi file, chỉ tải khi bật ti vi). Chưa đo tốc độ khung hình trên điện thoại thật (xem `07-world-3d.md` mục 5).

## Kết quả Lighthouse
_(chưa chạy)_

# Kiểm thử tải (US-10.7)

Hai công cụ cho cùng một mục tiêu:

| Công cụ | Dùng khi | Ghi chú |
|---|---|---|
| `apps/web/scripts/loadtest.ts` (Node) | Chạy nhanh trên máy dev/CI, **trả lời đúng** bằng game-engine, kiểm tra tính đúng đắn (không sở hữu kép, ví không âm) | Không cần cài thêm gì |
| `load/*.js` (k6) | Chạy từ máy riêng vào staging/production-like để có số liệu độc lập với máy chủ | Cần cài [k6](https://k6.io); chưa được chạy trong môi trường dựng dự án |

## Node
```
BASE_URL=http://localhost:3100 pnpm --filter web exec tsx --env-file=.env.local scripts/loadtest.ts --users 1000 --rps 50 --seconds 600
```
Thoát mã 0 khi p95 < 200 ms (start, submit-stage), lỗi 5xx/mạng < 0,5%, không sở hữu kép, không ví âm.

## k6
Token được tạo trực tiếp ở tầng server (đăng nhập thật dùng argon2 + giới hạn theo IP nên không hợp để bắn tải):
```
pnpm --filter web exec tsx --env-file=.env.local scripts/loadtest.ts --users 1000 --emit-tokens ../../load/tokens.json
BASE_URL=https://staging.example k6 run load/lessons.js     # 50 req/s × 10 phút, ngưỡng p95<200ms, lỗi<0,5%
BASE_URL=https://staging.example k6 run load/purchase.js    # 100 yêu cầu mua/giây, gồm cùng user cùng món
pnpm --filter web db:reconcile                              # sau mỗi lần chạy: phải 0 lệch
```
`tokens.json` hết hạn sau 15 phút (TTL access token) và **không** được commit (đã nằm trong `.gitignore`).
Khác biệt so với bản Node: k6 nộp chặng với `answers: []` (server chấm thiếu = sai) vì không dựng được kế hoạch câu hỏi; đường xử lý
của server (khóa phiên, giao dịch, sổ cái) giống hệt nhưng chặng chỉ đạt 0% chính xác.
Sau khi chạy phải kiểm tra thủ công: không có user sở hữu kép (`db.user_inventory.aggregate` theo `user_id,sku`) và không có ví âm.

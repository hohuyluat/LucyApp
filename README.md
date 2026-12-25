# Lucy — Life-Sim English & TOEIC

Game học tiếng Anh/TOEIC cho người Việt: chơi vô hạn, mỗi bài 15 từ lấy ngẫu nhiên từ kho nội dung dựng sẵn, XP → Level (tối đa 30), Xu → cửa hàng vật phẩm. **Không dùng AI** trong sản phẩm lẫn lúc dựng nội dung (CI chặn).

![Thị trấn 3D của Lucy: ghép từ tiếng Anh để giúp cụ bà qua đường](docs/images/lucy-town.webp)

## Chạy thử
```
pnpm i && pnpm play                       # MỘT LỆNH: cài deps, tạo .env.local, bật Mongo (docker), nạp dữ liệu, chạy dev và mở khi sẵn sàng
                                          #   (pnpm play:prod = build + chạy bản production; --port N, --no-warm)
# — hoặc từng bước —
pnpm db:up                                # Mongo replica set (docker, cổng 27027)
cp .env.example apps/web/.env.local       # đặt JWT_SECRET dài ≥ 32 ký tự
pnpm db:bootstrap && pnpm dev              # index + thêm cấu hình/danh mục còn thiếu (KHÔNG ghi đè app_config) → http://localhost:3000
                                          # pnpm db:init --reset = đặt lại app_config/danh mục về mặc định (chỉ dùng cho DB thử)
```
`db:seed` nạp **2 bài dữ liệu thử `DEV-FIXTURE`** (code từ chối publish chúng ở production). Kho nội dung thật dựng bằng `pnpm --filter web content …` — xem `content/inputs/README.md`.

## Kiểm tra
```
pnpm lint && pnpm test                         # typecheck + guard + unit/integration (cần pnpm db:up)
pnpm build && PORT=3100 pnpm --filter web start
BASE_URL=http://localhost:3100 pnpm --filter web exec tsx scripts/e2e-smoke.ts
BASE_URL=http://localhost:3100 pnpm --filter web exec tsx scripts/security-smoke.ts
pnpm --filter web exec playwright install chromium   # lần đầu
pnpm --filter web exec playwright test               # E2E trình duyệt: mobile + desktop, axe
```

## Tài liệu
- Sản phẩm/kỹ thuật: `docs/01-PRD.md`, `docs/02-technical-spec.md`, `docs/03-epics.md`, `docs/05-scope-revision-v3.md`; backlog `docs/stories/`.
- Vận hành & phát hành: `docs/runbooks/` · Rà soát: `docs/security-review.md`, `docs/a11y-review.md`, `docs/performance.md`, `docs/legal-review.md` · Tải: `load/README.md`.
- Quy tắc cho người/AI viết code: `CLAUDE.md`.
# LucyApp

# Lucy — Life-Sim English & TOEIC (hướng dẫn cho người/AI viết code)

Tài liệu gốc ở `docs/` (đọc `docs/03-epics.md` và `docs/05-scope-revision-v3.md` trước). Backlog theo Epic ở `docs/stories/`.

## Quy tắc bất biến
1. **KHÔNG dùng AI trong sản phẩm** (runtime lẫn lúc dựng nội dung): không SDK/hostname/khóa API AI. CI chạy `node scripts/guard/no-ai.mjs` và fail nếu vi phạm (US-0.11). Công cụ AI chỉ dùng để *viết code*.
2. **Server là nguồn sự thật của điểm và tiền.** Server chấm lại đáp án từ `seed`; không tin dữ liệu `correct` từ client.
3. **Xu/vật phẩm chỉ đổi qua** `apps/web/src/server/wallet.ts` (`credit/debit`) và `inventory.ts` (`grantItem/consumeItem/equipItem`), luôn trong `withTransaction`, luôn có `idempotency_key` (xem khóa ở `docs/02-technical-spec.md` §2.3). Không `$inc` thẳng vào `wallet.coins` (có test chặn).
4. **Mọi hằng số kinh tế/level nằm ở `app_config`** (mặc định ở `packages/schemas/src/config.ts`), không hard-code.
5. **Dữ liệu `DEV-FIXTURE` chỉ để chạy thử**; không được publish ở production. Kho nội dung thật dựng ở EPIC-02 từ nguồn mở + biên soạn tay, mỗi mẩu có `license` + `attribution`.
6. Tính năng "làm sau" (thanh toán/Kim cương/Pro, nhắc học, Arena, bảng xếp hạng) nằm sau cờ `*_enabled` (tắt) — không xóa thiết kế.

## Cấu trúc
```
apps/web              Next.js: UI (src/app, src/components) + API routes (src/app/api) + lớp server (src/server)
packages/game-engine  TS thuần (không DOM/Node): PRNG seed, kế hoạch câu hỏi, chọn bài, level, SRS, streak, thưởng. Coverage ≥ 95%
packages/schemas      zod: nội dung, API, app_config + config mặc định + dev-fixture
scripts/guard         rào chắn không-AI
```

## Lệnh
```
pnpm i
pnpm play               # MỘT LỆNH: deps + .env.local + Mongo + dữ liệu + dev (Turbopack) + làm nóng route; `pnpm play:prod` = build + start
pnpm db:up              # Mongo replica set (docker) — cổng 27027
cp .env.example apps/web/.env.local
pnpm db:bootstrap       # index + thêm config/danh mục còn thiếu (không ghi đè); dev-fixture chỉ khi chưa có bài nào
pnpm db:init [--reset]  # --reset mới ghi đè app_config/danh mục về mặc định. KHÔNG chạy e2e/seed trên DB thật: đặt MONGODB_DB=lucyapp_e2e
pnpm dev                # http://localhost:3000
pnpm test               # engine (unit) + web (integration, cần pnpm db:up)
pnpm lint               # typecheck + no-ai guard
pnpm --filter web db:reconcile   # đối soát ví = sổ cái (phải 0 lệch)
BASE_URL=http://localhost:3000 pnpm --filter web exec tsx scripts/e2e-smoke.ts   # E2E qua HTTP (cần server chạy)
BASE_URL=http://localhost:3000 pnpm --filter web exec tsx scripts/security-smoke.ts  # kiểm tra bảo mật qua HTTP
pnpm build && PORT=3100 pnpm --filter web start    # rồi: pnpm --filter web exec playwright test   # E2E trình duyệt (mobile+desktop, axe)
pnpm --filter web ops show | flag <tên> <bool> | access <tên> <bool> | invites <n>  # cờ/đăng ký/mã mời (có audit, hiệu lực ≤ 60 giây)
pnpm --filter web make-admin <email> [--revoke]    # admin chỉ cấp qua CLI
pnpm --filter web content <build|load|qa|review|publish|unpublish|list|licenses>   # kho nội dung (EPIC-02)
pnpm --filter web exec tsx --env-file=.env.local scripts/loadtest.ts --users 200 --rps 50 --seconds 60   # tải (xem load/README.md)
pnpm --filter web content import-open [--dry-run]   # dựng bài từ vựng nháp từ nguồn mở (nghĩa phải khớp hai nguồn)
pnpm --filter web content publish-drafts --skip-review --reason "…"  # phát hành bài nháp không duyệt tay: chỉ khi chủ sản phẩm quyết
pnpm --filter web exam:build [--no-photos]         # dựng lại kho luyện đề (src/content/exam.json, public/exam) từ nguồn mở
pnpm --filter web content import-zones [--dry-run]  # dựng bài nháp cho từng vùng từ nguồn mở (cần content/.cache/open)
pnpm --filter web content translate-export|translate-import [file.csv]  # bản dịch bài báo do NGƯỜI dịch
pnpm --filter web world:build                      # dựng lại từ vựng + hội thoại của thị trấn (src/content/world.json)
pnpm audit --prod --audit-level=high               # phụ thuộc (CI chạy)
scripts/ops/backup.sh && scripts/ops/restore-drill.sh   # backup + diễn tập khôi phục
```

Vận hành/phát hành: `docs/runbooks/` (launch-checklist, rollback, incidents, backup-restore, beta-ops); rà soát: `docs/security-review.md`, `docs/a11y-review.md`, `docs/performance.md`, `docs/legal-review.md`.

## Quy ước
- Giao dịch Mongo: dùng `withTransaction(db, async (session) => …)`; truyền `session` vào mọi thao tác DB bên trong.
- API: bọc bằng `route({ body, limit }, handler)` (`src/server/http.ts`) — đã có auth, kiểm Origin, rate-limit, map lỗi `AppError`.
- Test song song là bắt buộc cho: nộp chặng, mua, `grantItem`, `consumeItem`, equip.
- Chuỗi UI tiếng Việt nằm ở `apps/web/src/i18n/vi.json`, dùng `t("khu.vuc")`; test `i18n.test.ts` fail nếu component viết thẳng tiếng Việt.
- Test trình duyệt ở `apps/web/e2e/`: chọn phần tử theo role/tên truy cập (đừng dùng CSS); người dùng test tạo trực tiếp qua `register()` (helpers.ts) để khỏi dính rate-limit đăng ký.
- `ms` (thời gian trả lời) tính bằng `performance.now()` và kẹp [0, 600000]; `Date.now()` có thể nhảy lùi làm server từ chối cả chặng.
- Thế giới sống (`docs/08-living-world.md`): vật chạm được bọc `<Touch w="từ">`; từ mới của một nơi phải có vật 3D (`test/touch.test.ts`).
- Ôn tập (`src/server/review.ts`, `docs/09-upgrade-plan.md`): từ chỉ lên bậc khi ĐÃ tới hạn; ghi nhận ngày học qua `completeStudyDay` (`progress.ts`), không tự sửa `streak`.
- Luyện đề (`src/server/exam.ts`, luật dựng đề ở `packages/content/src/exam/`, `docs/09-upgrade-plan.md` mục 8): đáp án và giải thích không gửi về máy trước khi nộp; Nói/Viết không ghi DB. Đừng sửa tay `exam.json`: sửa luật rồi `exam:build`; luật mới phải có đúng 3 phương án chắc chắn sai và một dòng trong bảng `S` của `exam.test.ts`.
- Bộ class 3D UI: `.btn3d`, `.card`, `.pill`, `.bar` trong `apps/web/src/app/globals.css` (US-3.1/3.2 sẽ mở rộng).

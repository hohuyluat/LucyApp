# 02 · Technical Spec (v3)

Thay thế bản v2.1. Quy tắc nghiệp vụ tham chiếu `BR-xx` trong `01-PRD.md`.

## 1. Kiến trúc & cấu trúc repo

```
Trình duyệt (PWA, Next.js) ──REST/JSON, cookie auth──► Next.js API Routes (Node/TS) ──► MongoDB (replica set, transactions)
                                                              └─► Cloudflare R2 (audio, ảnh – chỉ đọc ở runtime)
Máy admin/CI:  scripts/content (dựng kho từ nguồn mở + luật) ──► R2 + MongoDB        ← KHÔNG có AI ở bất kỳ đâu
```
Không có scheduler, push, thanh toán ở phạm vi hiện tại (nằm sau cờ).

Monorepo (pnpm workspaces):
```
apps/web              Next.js: UI + API routes
packages/game-engine  TS thuần: PRNG seed, kế hoạch câu hỏi, bộ chọn bài, level, SRS, streak, thưởng (client + server dùng chung, ≥ 95% coverage)
packages/schemas      zod: nội dung, API, app_config
scripts/content       pipeline dựng kho nội dung (chỉ chạy ở máy admin/CI)
```
Ràng buộc: CI chặn mọi dependency/hostname AI (US-0.11).

## 2. Data model v3 — 15 collection

| # | Collection | Mục đích | Index chính |
|---|---|---|---|
| 1 | `users` | Hồ sơ, ví Xu, XP/level, streak, cài đặt | `email` unique; `total_xp(-1)` (cho bảng xếp hạng tùy chọn) |
| 2 | `lessons` | Bài 15 từ (kho dựng sẵn) | `lesson_id` unique; `is_published+zone+difficulty` |
| 3 | `word_bank` | Bản phẳng từ để truy vấn nhiễu/SRS | `word_id` unique; `pos+zone` |
| 4 | `user_word_progress` | SRS theo từ | `user_id+word_id` unique; `user_id+next_review_at` |
| 5 | `lesson_sessions` | Một lần chơi 1 bài (seed, chặng, kết quả) | `user_id+status`; `user_id+completed_at(-1)`; `user_id+lesson_id` |
| 6 | `wallet_transactions` | Sổ cái Xu | `idempotency_key` unique; `user_id+created_at(-1)` |
| 7 | `shop_items` | Danh mục vật phẩm | `sku` unique; `is_active+slot` |
| 8 | `user_inventory` | Kho đồ | `user_id+sku` unique; `user_id+slot+is_equipped` |
| 9 | `inventory_transactions` | Sổ cái vật phẩm (tặng/mua/dùng) | `idempotency_key` unique; `user_id+created_at(-1)` |
| 10 | `app_config` | Kinh tế, level, zone, cờ | `_id` |
| 11 | `analytics_events` | Sự kiện KPI | `name+ts`; `user_id+ts`; TTL `ts` 180 ngày |
| 12 | `content_reports` | Báo lỗi nội dung | `status+created_at` |
| 13 | `auth_sessions` | Refresh token (hash, xoay vòng) | `refresh_hash` unique; TTL `expires_at` |
| 14 | `email_tokens` | Token đặt lại mật khẩu (xác minh: sau) | `token_hash` unique; TTL `expires_at` |
| 15 | `admin_audit_logs` | Nhật ký admin | `admin_id+ts(-1)` |

*Dự phòng cho giai đoạn sau (chưa tạo):* `payment_orders` (với `purge_at` TTL 90 ngày, **không** TTL theo `expires_at`).
*Đã bỏ so với v2.1:* `league_cohorts`, `league_results`, các trường `weekly_xp`, `current_day`, `current_day_unlock_date`, `early_unlock_*`, `reminder.*`.

### 2.1 `users`
```jsonc
{ "email": "…", "password_hash": "argon2id…", "auth_providers": ["password"], "role": "user",
  "display_name": "Minh Anh", "toeic_target": 750,
  "level": 7, "total_xp": 2150,                       // level = f(total_xp), cache trong user (xem §4.4)
  "wallet": { "coins": 450, "gems": 0 },              // gems: dự trữ cho thanh toán
  "daily": { "date": "2026-12-04", "coins_earned": 85 },   // trần Xu/ngày
  "streak": { "current": 4, "longest": 12, "last_completed_date": "2026-12-03", "freeze_shields": 2 },
  "stats": { "lessons_completed": 31, "words_learned": 0 },
  "settings": { "music": true, "sfx": true, "timezone": "Asia/Ho_Chi_Minh" },
  "onboarding": { "completed_at": null }, "consent": { "terms_version": "1", "accepted_at": "…" },
  "subscription": null,                               // dự trữ
  "created_at": "…", "deleted_at": null }
```
Bất biến: `wallet.coins ≥ 0`; `level ∈ [1, max_level]`.

### 2.2 `lesson_sessions`
```jsonc
{ "user_id": "…", "lesson_id": "L012", "zone": "LOGISTICS", "seed": 183746211, "local_date": "2026-12-04",
  "status": "IN_PROGRESS",            // IN_PROGRESS | STAGES_DONE | CHEST_CLAIMED | ABANDONED
  "word_ids": ["…×15"], "review_word_ids": ["…"],      // chốt lúc tạo
  "stages": [ { "idx": 0, "status": "DONE", "correct": 5, "total": 6, "xp": 90, "coins": 15, "completed_at": "…" } ],
  "accuracy": 0.83, "stars": 2, "started_at": "…", "completed_at": null }
```
Một user chỉ có tối đa 1 phiên `IN_PROGRESS` (partial unique index `{user_id}` where `status='IN_PROGRESS'`).

### 2.3 `wallet_transactions` & `inventory_transactions`
```jsonc
// wallet_transactions
{ "user_id": "…", "idempotency_key": "STAGE:u1:s9:0", "type": "EARN_STAGE", "currency": "COINS",
  "amount": 15, "balance_after": 465, "ref": { "session_id": "…", "sku": null }, "created_at": "…" }
// inventory_transactions
{ "user_id": "…", "idempotency_key": "LEVELUP:u1:10", "sku": "HAT_PILOT", "delta": 1,
  "source": "LEVEL_UP", "ref": { "level": 10 }, "created_at": "…" }
```
`type` (Xu): `EARN_STAGE, EARN_CHEST, EARN_LEVELUP, EARN_STREAK_MILESTONE, EARN_WELCOME, EARN_LIFE, EARN_STAMP, SPEND_LIFE, REFUND_DUPLICATE_GIFT, SPEND_SHOP, ADMIN_ADJUST`.
`source` (vật phẩm): `PURCHASE, LEVEL_UP, WELCOME, STREAK_MILESTONE, ADMIN, EVENT, CONSUME`.
Khóa idempotency: `STAGE:{user}:{session}:{stage}`, `CHEST:{user}:{session}`, `LEVELUP:{user}:{level}`, `WELCOME:{user}`, `STREAK:{user}:{milestone}`, `SHOP:{user}:{client_key}`, `GIFT:{user}:{source}:{ref}`, `ADJ:{admin}:{uuid}`; đời sống: `LIFE:` (bữa ăn), `LIFERUN:` (hội thoại, đề nhanh), `LIFEDAY:` (việc hôm nay), `STAMP:` (con dấu), `STAMPGIFT:` (cúp đủ 9 dấu).

### 2.4 `shop_items` / `user_inventory`
```jsonc
{ "sku": "HAT_PILOT", "type": "OUTFIT", "slot": "OUTFIT", "name_vi": "Mũ phi công",
  "price_coins": 450, "min_level": 8, "rarity": "RARE", "stackable": false, "max_stack": 1,
  "asset_url": "…", "is_active": true, "sort": 40 }
{ "user_id": "…", "sku": "HAT_PILOT", "slot": "OUTFIT", "quantity": 1, "is_equipped": true,
  "acquired_at": "…", "acquired_via": "LEVEL_UP" }
```
`slot` ∈ `OUTFIT, FRAME, PET, NONE` (tiêu hao). Index một phần: `{user_id, slot}` unique where `is_equipped=true` (bảo đảm 1 món/slot).

### 2.5 `app_config`
```jsonc
{ "_id": "economy", "values": { "xp_per_correct": 10, "combo_step": 2, "combo_cap": 10, "stage_xp": 20, "stage_coins": 15,
    "chest_xp": 30, "chest_coins": 30, "chest_accuracy_bonus": 10, "daily_coin_cap": 200, "review_cap_session": 5,
    "streak_milestones": { "7": 50, "30": 150, "100": 500 }, "shield_price_coins": 80, "shield_max": 5,
    "duplicate_gift_coins_ratio": 0.5, "welcome_coins": 50, "starter_item": "HAT_WOOL" } }
{ "_id": "levels", "values": { "type": "quadratic", "base": 100, "max_level": 30, "titles": [ {"from":1,"to":5,"name":"Tân binh"}, … ] } }
{ "_id": "level_rewards", "values": { "default_coins_per_level": 10, "items": { "5": ["FRAME_BRONZE"], "10": ["HAT_PILOT"], … } } }
{ "_id": "zones", "values": [ { "zone_id": "OFFICE", "name_vi": "Văn phòng", "min_level": 1 }, … ] }
{ "_id": "flags", "values": { "shop_enabled": true, "arena_enabled": false, "leaderboard_enabled": false, "payments_enabled": false } }
```

## 3. Schema nội dung v3 (kho dựng sẵn)

### 3.1 `lessons`
```jsonc
{ "lesson_id": "L012", "zone": "LOGISTICS", "difficulty": 2, "title_vi": "Xử lý sự cố giao hàng", "title_en": "Handling Delivery Delays",
  "is_published": true, "curation": { "status": "REVIEWED", "reviewed_by": "…", "reviewed_at": "…" }, "words": [ Word × 15 ] }
```

### 3.2 `Word`
```jsonc
{ "word_id": "L012_w01", "word": "shipment", "pos": "noun", "phonetic": "/ˈʃɪp.mənt/", "meaning_vi": "lô hàng, sự vận chuyển",
  "audio": { "url": "https://cdn…/shipment.mp3", "tts": "FILE",           // hoặc "BROWSER" (không có file → speechSynthesis)
             "source": { "type": "DICTIONARY", "id": "…", "license": "…", "attribution": "…" } },
  "image": { "kind": "EMOJI", "emoji": "📦" },                          // EMOJI | PHOTO{url,source} | NONE
  "examples": [ { "id": "ex1", "en": "Please track the shipment using this code.", "vi": "Vui lòng theo dõi lô hàng bằng mã này.",
                  "tag": "WORK", "audio_url": null, "source": { "type": "TATOEBA", "id": "12345", "license": "CC BY 2.0 FR", "attribution": "…" } } ],
  "drills": {
    "cloze": { "example_id": "ex1", "sentence": "Please track the _____ using this code.", "answer": "shipment",
               "options": { "kind": "VOCAB", "distractors": ["…","…","…"] },
               "grammar_note": "Sau mạo từ 'the' cần một Danh từ." },
    "reply": { "question": "When will the shipment arrive?", "correct": "By tomorrow afternoon.", "distractors": ["In the warehouse.","Yes, it is."] }   // tùy chọn
  },
  "word_family": { "noun": "shipment", "verb": "ship", "adj": null, "adv": null },                // tùy chọn
  "distractor_ids": ["L003_w07", "…≥6"],
  "video_clip": { "youtube_id": "…", "start_sec": 42, "end_sec": 49, "subtitle_en": "…", "subtitle_vi": "…",
                  "source": "…", "health": { "status": "UNCHECKED" } }                          // tùy chọn (US-8.4)
}
```
`tag` (ví dụ) ∈ `WORK | LIFE | null`. `source.license` bắt buộc cho `audio`, mọi `examples`, `image.kind=PHOTO`.

### 3.3 Quy tắc validator (US-2.1 / 2.7)
- Mỗi bài đúng 15 từ; `word_id` và `lesson_id` duy nhất; `pos` ∈ {noun, verb, adj, adv, prep, conj, phrase}; `difficulty` ∈ 1..5; `zone` thuộc danh sách zone.
- Mỗi từ có `meaning_vi`, `phonetic` (cảnh báo nếu thiếu), ≥ 1 `examples` có `vi` (cảnh báo nếu < 2) với độ dài 4–12 từ.
- `drills.cloze.sentence` có **đúng một** `_____`; `answer` ∉ `distractors`; 3 nhiễu khác nhau; với `kind=FORM` cần `word_family` có ≥ 3 dạng khác nhau.
- `drills.reply` (nếu có): ≥ 2 nhiễu, không trùng `correct`.
- Mọi URL media trả HTTP 200 (HEAD) và đúng content-type; mọi nguồn có `license` + `attribution`.
- `video_clip` (nếu có): 5 ≤ `end−start` ≤ 10, `subtitle_en` không rỗng.
- Không có từ trùng trong cùng bài; cảnh báo trùng giữa các bài.

### 3.4 Pipeline dựng kho (không AI) — các bước
`CSV từ gốc (2.2) → nhập từ điển + câu ví dụ từ nguồn mở, cache (2.3) → audio từ nguồn / dự phòng BROWSER (2.4) → hình emoji/ảnh mở (2.5) → drills bằng luật (2.11) → gom bài + ghi DB + nhiễu (2.6) → QA (2.7) → duyệt tay (2.8) → publish (2.10)`.
Luật tạo cloze: che từ mục tiêu và biến cách trong câu ví dụ; ghi chú ngữ pháp theo mẫu ngữ cảnh quanh chỗ trống (≥ 12 luật); `reply` từ thư viện mẫu viết tay (≥ 40) — chỉ cho từ phù hợp.

## 4. Thuật toán (`packages/game-engine`)

### 4.1 Chọn bài (BR-01)
1. Nếu có phiên `IN_PROGRESS` chưa quá 24 giờ → trả lại; quá hạn → đánh dấu `ABANDONED`.
2. Ứng viên = bài `is_published` thuộc zone đã mở (`min_level ≤ level`) (hoặc zone chọn) và `difficulty` trong dải theo `level`/`toeic_target`.
3. Trọng số `w = base × freshness`, `base = 3` nếu chưa từng chơi, `1` nếu đã chơi; `freshness = 1 + min(days_since_played, 30)/10`. Loại 5 bài chơi gần nhất (giảm xuống nếu số ứng viên ≤ 5; ưu tiên giữ ≥ 1 ứng viên).
4. Rút theo PRNG (`seed` mới, lưu trong session); không có ứng viên (zone chưa có bài) → lỗi `NO_CONTENT` chỉ khi toàn kho trống.

### 4.2 Kế hoạch câu hỏi
`seed` → `mulberry32(seed + stageIdx)`. Chặng *k* lấy `word_ids[5k…5k+4]`; từ ôn ≤ 2/chặng. Ứng viên theo từ: `CLOZE` (có cloze), `AUDIO_PICK` (hình ≠ NONE, ≥ 3 hình nhiễu), `REPLY` (có reply), `BLOCKS` (ví dụ 4–12 token); chọn loại ít dùng nhất, hòa → xoay `[REPLY, CLOZE, AUDIO_PICK, BLOCKS]` bắt đầu từ `stageIdx`; không có loại nào → `MEANING`. `qid = "{stage}:{word_id}:{type}"`. Quiz nghĩa: 3 nhiễu rút từ `distractor_ids`.

### 4.3 Chấm & thưởng ở server (`submit-stage`) — một transaction
Input `{session_id, stage_idx, attempt_id, answers[{qid, value, ms}]}`. Server tái tạo kế hoạch từ `seed`, tự tính đúng/sai, combo, XP, Xu thô theo `app_config`.
1. Áp **trần Xu/ngày**: `grant = min(raw_coins, cap − users.daily.coins_earned)` (đặt lại `daily` nếu `daily.date ≠ hôm nay local`).
2. Ghi `wallet_transactions` (`STAGE:…`), cập nhật `lesson_sessions`, `user_word_progress`.
3. `total_xp += xp`; `level_after = levelFromXp(total_xp)`; với mỗi level `l ∈ (level_before, level_after]` thưởng Xu (`LEVELUP:{user}:{l}`) và `grantItem` (quà theo config).
4. Chặng 3: `lessons_completed++`, streak (§4.5), `stars/accuracy`, trạng thái `STAGES_DONE`.
Idempotent theo `STAGE:{user}:{session}:{stage}`. Lỗi → rollback toàn bộ. `claim-chest` tương tự với `CHEST:{user}:{session}` (cũng áp trần ngày; thưởng XP + level như trên).

### 4.4 Level
`threshold(L) = base·(L−1)·L/2`; `levelFromXp(xp) = min(max_level, max{L : threshold(L) ≤ xp})`; `xp_in_level = xp − threshold(L)`; ở `max_level` thanh đầy ("MAX"). `users.level` được cập nhật trong transaction; mọi chỗ khác đọc `users.level`. Đổi cấu hình: job `recompute-levels` (script) áp lại, **không bao giờ giảm** level.

### 4.5 SRS & Streak
- **SRS** `ladder=[1,3,7,14,30]`: từ mới `level=0, interval=1, next_review_at = ngày lịch local kế tiếp 00:00`; ôn đúng `level=min(level+1,4), interval=ladder[level]`; ôn sai `level=0, interval=1, wrong_count++`; trong cùng chặng nhiều câu cho một từ: sai nếu có ≥ 1 sai; `mastered = level ≥ 3`. `ease_factor` giữ 2.5.
- **Streak**: `effective_streak(user, today)` — `gap = daysBetween(last_completed_date, today)`: `gap ≤ 1` → `current`; `gap−1 ≤ shields` → `current`; ngược lại 0. Khi hoàn thành bài ngày D: nếu `last_completed_date == D` giữ; `D−1` → +1; cách k ngày (k = gap−1) đủ `shields ≥ k` → trừ k và +1, ngược lại = 1; cập nhật `longest`; mốc → `STREAK:{user}:{m}`.

### 4.6 Tặng & tiêu hao vật phẩm (`grantItem` / `consumeItem`)
Trong transaction: kiểm `idempotency_key` (`inventory_transactions`), upsert `user_inventory`. Món không cộng dồn đã có hoặc vượt `max_stack` → không cấp, ghi `REFUND_DUPLICATE_GIFT` Xu = `price × duplicate_gift_coins_ratio` (không tính vào trần ngày). `consumeItem` yêu cầu `quantity ≥ qty`. Trang bị: một transaction gỡ món cũ cùng slot rồi gắn món mới.

## 5. API contract

Quy ước: JSON; lỗi `{ "error": { "code", "message" } }`; auth bằng cookie HttpOnly + kiểm `Origin` cho request ghi; endpoint ghi Xu/vật phẩm **idempotent**. Mã lỗi: `UNAUTHENTICATED 401, FORBIDDEN 403, NOT_FOUND 404, VALIDATION 422, RATE_LIMITED 429, INSUFFICIENT_FUNDS 409, LEVEL_TOO_LOW 409, ALREADY_OWNED 409, INVENTORY_FULL 409, NO_CONTENT 409, FEATURE_DISABLED 403`.

| Nhóm | Endpoint | Ghi chú |
|---|---|---|
| Auth | `POST /api/auth/register`, `/login`, `/refresh`, `/logout`; `GET /api/auth/google` (+callback, P1); `POST /api/auth/forgot-password`, `/reset-password` (P1) | argon2id; refresh xoay vòng |
| Me | `GET /api/me`; `PATCH /api/me/settings`; `POST /api/me/onboarding`; `DELETE /api/me`; `GET /api/me/export` | `GET /api/me`: hồ sơ, ví, level/xp, streak hiệu lực, `daily` |
| Zones | `GET /api/zones` | zone + khóa/mở + tiến độ + phiên dở |
| Learning | `POST /api/lessons/start {zone?}` | chọn bài (§4.1) hoặc tiếp tục phiên; trả 15 từ, từ ôn, `seed`, trạng thái chặng |
| Learning | `POST /api/lessons/submit-stage` | §4.3; trả `{xp_gained, coins_gained, coins_capped, level_before, level_after, gifts[]}` |
| Learning | `POST /api/lessons/claim-chest` | idempotent; cần 3 chặng xong |
| Shop | `GET /api/shop/items`; `POST /api/shop/purchase {sku, qty?, idempotency_key}` | giá từ DB; kiểm level/Xu trong transaction |
| Inventory | `GET /api/inventory`; `POST /api/inventory/equip`, `/unequip` | 1 món/slot |
| Feedback | `POST /api/content-reports`, `POST /api/events` | giới hạn tần suất |
| Admin | `/api/admin/lessons*`, `/clips*`, `/reports*`, `/shop-items*`, `/wallet*`, `/metrics` | `role=admin` + audit |
| *(sau)* | `/api/payments/*`, `/api/cron/*`, `/api/arena/*`, `/api/leaderboard`, `POST /api/me/push-subscription` | sau cờ |

## 6. Thanh toán VietQR — *làm sau* (thiết kế giữ nguyên để tham chiếu)

Dùng khi bắt đầu các story `[Làm sau]` của EPIC-06; bật `payments_enabled`, tạo collection `payment_orders`.
```
create → payment_orders{PENDING, expires_at +15’} → trả QR
 → user chuyển khoản → cổng gọi webhook
 → [1] xác thực chữ ký trên RAW BODY (so sánh timing-safe)
 → [2] tìm order theo order_code; không thấy → 200 + log
 → [3] kiểm số tiền == vnd_amount; sai → NEEDS_REVIEW, KHÔNG cộng, cảnh báo
 → [4] transaction: order.status ∈ {PENDING,EXPIRED} → PAID/PAID_LATE (cập nhật có guard)
        + insert wallet_transactions (idempotency_key = PAY:{provider}:{order_code})
        + $inc wallet.gems HOẶC set/extends subscription
 → [5] trùng → 200 no-op;  lỗi tạm thời → 5xx để cổng gửi lại
```
- `payment_orders`: `{order_code, user_id, sku, vnd_amount, provider, provider_ref, qr_payload, status: PENDING|PAID|PAID_LATE|EXPIRED|NEEDS_REVIEW|CANCELLED, created_at, expires_at, paid_at, purge_at(+90 ngày)}`. **Không** TTL ở `expires_at` (xóa đơn sẽ mất khả năng đối soát tiền về muộn); TTL chỉ ở `purge_at`.
- Chữ ký: PayOS dùng HMAC-SHA256 với checksum key; SePay xác thực theo cơ chế riêng (API key) — *đọc tài liệu cổng khi triển khai*, đóng gói sau interface `PaymentProvider`.
- Đối soát (10 phút): đơn `PENDING` quá hạn → hỏi cổng; đã trả → xử lý như webhook; chưa → `EXPIRED`.
- Pro: `expires_at = max(now, hiện tại) + thời_hạn_gói`; `isPro()` kiểm tra ở server.
- Hoàn tiền: admin tạo `ADMIN_ADJUST`/`REFUND` có lý do và audit.

## 7. Bảo mật & quyền riêng tư
- Mật khẩu **argon2id**; access JWT 15 phút + refresh xoay vòng lưu hash; cookie `HttpOnly; Secure; SameSite=Lax`; kiểm `Origin` cho request ghi.
- Rate limit: login/register/forgot (IP+email), purchase, events, content-reports; Turnstile ở đăng ký/quên mật khẩu.
- **Chống gian lận:** server chấm lại; thưởng một lần/(session, stage); sổ cái idempotent; trần Xu/ngày; test song song bắt buộc cho mua/tặng/nộp chặng.
- CSP cho phép R2 domain (và YouTube nếu bật video); header bảo mật chuẩn.
- PII: email, tên hiển thị. Log không chứa PII thô. Xóa tài khoản: ẩn danh hóa, giữ sổ cái với id ẩn danh.
- Dữ liệu nguồn: ghi công theo giấy phép (US-2.12); không nhúng dữ liệu không rõ giấy phép.
- Tuân thủ: Nghị định 13/2023/NĐ-CP (đồng ý khi đăng ký, quyền xuất/xóa) — *cần tư vấn pháp lý trước khi ra công chúng*.

## 8. Yêu cầu phi chức năng
| Mã | Yêu cầu | Đo bằng |
|---|---|---|
| NFR-01 | API p95 < 200 ms; audio/ảnh < 500 ms qua CDN; hiệu ứng 60 fps trên mobile | k6, Lighthouse |
| NFR-02 | **Không AI**: không SDK/hostname AI trong repo (kể cả script); chi phí định kỳ cho nội dung = 0 | CI (US-0.11) |
| NFR-03 | Toàn vẹn tiền/vật phẩm: mọi biến động Xu/vật phẩm trong transaction, idempotent, đối soát ví = 0 lệch | test song song, job đối soát |
| NFR-04 | Media chịu lỗi: thiếu/lỗi video → thẻ hình+audio ≤ 2 giây | Playwright |
| NFR-05 | Bảo mật (§7) | Rà soát US-10.5 |
| NFR-06 | Trợ năng WCAG 2.1 AA luồng chính; chạm ≥ 44 px; `prefers-reduced-motion`; Part 2 có chế độ không giới hạn thời gian | axe/Lighthouse |
| NFR-07 | iOS Safari ≥ 16.4, Chrome/Edge/Firefox 2 bản gần nhất, Android Chrome; 360 px → desktop | Ma trận test |
| NFR-08 | Sẵn sàng 99,5%/tháng; RPO ≤ 24h; RTO ≤ 4h; **cluster production phải có backup** (nhiều gói miễn phí không có) | Diễn tập restore |
| NFR-10 | 1.000 user đồng thời, 50 req/s | k6 (US-10.7) |
| NFR-11 | Quan sát: Sentry, log `request_id`, cảnh báo lệch ví | Cấu hình |
| NFR-12 | PWA: cài được; cache bài đang chơi; offline rõ ràng | Lighthouse PWA |
| NFR-13 | JS ban đầu ≤ 250 KB gzip; LCP ≤ 2,5 s trên 4G; Lottie/Framer tải lười | Lighthouse CI |
| NFR-14 | i18n: chuỗi UI trong file ngôn ngữ (vi) | Lint |
| NFR-15 | Không phát âm thanh trước thao tác đầu tiên | Test iOS/Android |

## 9. Danh mục sự kiện Analytics
Mọi sự kiện có `ts`, `user_id`, `session_id`; sự kiện về điểm/tiền do **server** ghi.

| Sự kiện | Thuộc tính | Phục vụ |
|---|---|---|
| `signup_completed`, `onboarding_completed` | method | Retention, funnel |
| `lesson_started` | lesson_id, zone, resumed | Hoàn thành bài, retention |
| `word_card_viewed` | word_id, media (VIDEO/CARD) | Funnel |
| `video_fallback_shown` | word_id, reason | Guardrail |
| `quiz_answered`, `minigame_answered` | word_id, type, correct, ms | Chất lượng nội dung |
| `stage_completed` | lesson_id, stage, correct, total, coins_capped | Funnel, kinh tế |
| `lesson_completed` | lesson_id, stars, accuracy | KPI |
| `chest_opened` | lesson_id | |
| `level_up` | from, to, gifts | Phân bố level |
| `coin_cap_reached` | | Sức khỏe kinh tế |
| `shop_viewed`, `purchase_completed` | sku, price | Kinh tế |
| `item_equipped`, `item_gifted` | sku, source | Kinh tế |
| `streak_broken`, `shield_used` | | |
| `content_reported` | kind | Guardrail |

## 10. Chất lượng: Test, DoR, DoD
**Test:** unit (engine: PRNG, kế hoạch, bộ chọn bài, level, SRS, streak, thưởng; validator nội dung; luật dựng drill) → integration (API + Mongo replica set trong CI) → E2E Playwright → k6.
**Bắt buộc test song song** cho: nộp chặng, mua, `grantItem`, `consumeItem`, equip.
**DoR:** có persona + AC kiểm chứng được · phụ thuộc xong hoặc có mock · tham chiếu UI · dữ liệu mẫu · ước lượng.
**DoD:** AC pass · test theo mức trên · lint/typecheck/CI xanh (gồm rào chắn không AI) · không thêm cảnh báo a11y · sự kiện analytics đã gắn · i18n · runbook cập nhật nếu đổi vận hành · demo được trên staging.

## 11. Môi trường & cấu hình
`local` (Mongo replica set bằng docker) → `staging` → `production`. Biến chính: `MONGODB_URI`, `JWT_SECRET`, `COOKIE_DOMAIN`, `R2_*`, `RESEND_API_KEY` (đặt lại mật khẩu), `SENTRY_DSN`, `TURNSTILE_*`, `GOOGLE_OAUTH_*`. **Không có khóa AI** trong bất kỳ môi trường nào. Biến thanh toán/Push/Cron: thêm khi làm các story `[Làm sau]`.

## 12. Phụ lục — Nhắc học theo giờ *(làm sau, US-5.6)*
Cần scheduler ngoài app (Cloudflare Cron/GitHub Actions/Vercel Pro) gọi `POST /api/cron/send-reminders` (Secret Header) mỗi 15 phút. Với mỗi timezone: chọn user bật nhắc, `time_hhmm ≤ local_now < time_hhmm + 2h`, `last_notified_date ≠ hôm nay`, chưa hoàn thành bài hôm nay, có Push hoặc email. **Claim trước khi gửi**: `findOneAndUpdate({_id, last_notified_date:{$ne: today}}, {$set:{last_notified_date: today}})`, chỉ gửi nếu claim thành công. Gửi Push; 404/410 → xóa subscription, dự phòng Email. Tối đa 1 thông báo/user/ngày. Cần thêm: trường `reminder{enabled,time_hhmm,push_subscription,last_notified_date}` ở `users`, Web Push VAPID, PWA (iOS chỉ nhận push khi đã cài ra màn hình chính).

# Rà soát bảo mật (US-10.5) — OWASP ASVS cấp 1

**Phạm vi & giới hạn trung thực:** đây là rà soát do nhóm phát triển tự thực hiện, bằng test tự động + đọc code. **Không phải kiểm thử xâm nhập độc lập.** Khuyến nghị có người ngoài rà soát trước khi mở rộng công chúng. Trạng thái: ✅ có test tự động chứng minh · 🟡 có cài đặt nhưng chưa có test/đo trực tiếp · ❌ chưa làm.

Nguồn bằng chứng: `apps/web/scripts/security-smoke.ts` (HTTP thật), `apps/web/test/*.test.ts` (integration, Mongo thật), `apps/web/e2e/*.spec.ts` (trình duyệt), `pnpm audit`.

## 1. Xác thực & phiên (ASVS V2/V3)
| Kiểm soát | Trạng thái | Bằng chứng |
|---|---|---|
| Băm mật khẩu argon2id | ✅ | `auth.ts` `hashPassword`; export không chứa `password_hash` (test auth + E2E) |
| Chính sách mật khẩu (độ dài, không trùng email) | ✅ | `auth.test.ts` "chính sách mật khẩu" |
| Không dò được tài khoản (login/forgot cùng phản hồi) | ✅ | security-smoke "chống dò tài khoản" |
| Access token ngắn (15 phút) + refresh xoay vòng | ✅ | `auth.test.ts` refresh; e2e-smoke "refresh xoay vòng" |
| Dùng lại refresh token cũ ⇒ thu hồi cả họ phiên | ✅ | `auth.test.ts`, e2e-smoke |
| 20 refresh song song cùng token ⇒ đúng 1 thành công | ✅ | `auth.test.ts` |
| Đăng xuất / đăng xuất mọi thiết bị | ✅ | `auth.test.ts` |
| Cookie `httpOnly`, `sameSite=lax`, `secure` (production) | 🟡 | `http.ts setAuthCookies`; `secure` chỉ bật khi chạy HTTPS production — chưa kiểm trên domain thật |
| Token reset: dùng một lần, hết hạn, thu hồi phiên cũ | ✅ | `auth.test.ts` |
| Giới hạn đăng nhập (8 lần/15 phút/IP+email) | ✅ | security-smoke: 8 lần sai → 401, lần 9 → 429 |
| Giới hạn đăng ký 10/giờ/IP; email dùng-một-lần bị chặn | ✅ | security-smoke (từng gặp RATE_LIMITED thật khi chạy lặp) |
| CAPTCHA Turnstile | 🟡 | backend có (`verifyTurnstile`, test với fetch giả); **chưa gắn widget vào form** và chưa thử với khóa thật |

## 2. Kiểm soát truy cập & IDOR (V4)
| Kiểm soát | Trạng thái | Bằng chứng |
|---|---|---|
| Mọi route `/api/*` cần đăng nhập trừ danh sách công khai | ✅ | `route()` mặc định `auth: true`; e2e-smoke "chưa đăng nhập → 401" |
| User B không nộp/mở rương phiên của A (404, không lộ tồn tại) | ✅ | security-smoke "IDOR" |
| Kho đồ / export / `/api/me` luôn của chính mình | ✅ | security-smoke |
| Mọi route admin ⇒ 403 với user thường; không tự nâng quyền | ✅ | security-smoke "quyền admin"; Playwright (`/admin` → 403, không thấy link) |
| Admin chỉ cấp qua CLI | ✅ | `setRole` chỉ gọi từ `make-admin.ts` |
| **Quét tự động mọi endpoint nhận id** | 🟡 | các endpoint nhận `session_id`/`sku` đã có test; chưa có bộ quét sinh tự động từ danh sách route (SEC-2) |

## 3. Đầu vào độc hại (V5)
| Kiểm soát | Trạng thái | Bằng chứng |
|---|---|---|
| Toán tử NoSQL trong body bị từ chối (zod) | ✅ | security-smoke (login + settings) |
| XSS qua tên hiển thị / ghi chú báo lỗi | ✅ | React thoát HTML; `grep -rn dangerouslySetInnerHTML\|innerHTML apps/web/src` ⇒ 0 kết quả; Playwright `xss.spec.ts`: 3 payload không thành HTML/script ở trang chính, Hồ sơ, Cửa hàng, Kho đồ. **Chưa kiểm**: bảng xếp hạng (đang tắt), trang admin, ghi chú báo lỗi/phản hồi |
| Giới hạn kích thước/số lượng (events ≤ 20/lô, answers ≤ 50, value ≤ 500) | ✅ | `schemas/api.ts`, smoke "events: tối đa 20/lô" |
| Lệnh cho Lucy (`POST /api/life/command`): câu ≤ 120 ký tự, server tự hiểu lại câu, không đụng tới Xu | ✅ | security-smoke: object, câu quá dài, HTML → 422; chưa đăng nhập → 401; Origin lạ → 403. Giới hạn 60 lần/phút chưa có test riêng |
| Zod 4: lỗi cấp phát bộ nhớ với collection lớn (GHSA) | ✅ | đã nâng `zod` lên ≥ 4.6.6 (xem mục 6) |

## 4. CSRF & header (V13/V14)
| Kiểm soát | Trạng thái | Bằng chứng |
|---|---|---|
| Origin bắt buộc và phải khớp cho mọi request ghi | ✅ | security-smoke: Origin lạ và thiếu Origin → 403 trên mọi route ghi |
| CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `script-src` không mở domain ngoài, chỉ nhúng `youtube-nocookie`) | ✅ | security-smoke snapshot header |
| HSTS, nosniff, referrer-policy, permissions-policy, không lộ `X-Powered-By` | ✅ | security-smoke. Micro mở cho chính trang (`microphone=(self)`) để luyện Nói; bản ghi chỉ nằm trên máy người học |
| `script-src` KHÔNG có `'unsafe-inline'` | ❌ | **Hiện có** `script-src 'self' 'unsafe-inline'` (`next.config.mjs`) vì Next chèn script khởi tạo nội tuyến. Nghĩa là CSP **không** chặn được XSS nội tuyến; chỉ còn dựa vào việc React thoát HTML + không dùng `dangerouslySetInnerHTML` (đã grep: 0 chỗ). Đổi sang nonce cần middleware + render động toàn bộ trang (SEC-4) |

## 5. Gian lận kinh tế & race (đặc thù sản phẩm)
| Kiểm soát | Trạng thái | Bằng chứng |
|---|---|---|
| Server chấm lại từ `seed`, không tin `correct` từ client | ✅ | e2e-smoke (giá client gửi bị bỏ qua; nộp chặng 2 khi chưa xong chặng 1 → 422) |
| Đề luyện thi phát về máy không kèm đáp án, giải thích; không nộp được bài của người khác | ✅ | security-smoke; `exam.test.ts` |
| Nộp chặng lặp 10 lần song song ⇒ cùng kết quả, không nhân thưởng | ✅ | e2e-smoke; `economy.test.ts` |
| Mua song song cùng (user, món) ⇒ không sở hữu kép, không ví âm | ✅ | `economy.test.ts`, `loadtest.ts`, Playwright `economy.spec.ts` |
| `grantItem`/`consumeItem`/equip song song | ✅ | `inventory.test.ts` |
| Ví = sổ cái sau mọi lần chạy smoke | ✅ | `db:reconcile` cuối `security-smoke`/`e2e-smoke` |
| `ms` (thời gian trả lời) âm làm hỏng việc nộp chặng | ✅ (đã sửa) | phát hiện bằng Playwright; client dùng `performance.now()` + kẹp, `Lesson.tsx` kẹp lại trước khi nộp |

## 6. Phụ thuộc & secret (V1/V14)
- `pnpm audit --prod`: lần đầu **5 lỗ hổng** (3 High, 2 Moderate): `zod` <4.6.6 và `postcss` ≤8.5.22 (qua `next`). Đã xử lý: nâng `zod` lên 4.6.7 (sửa các chỗ `z.record` đổi chữ ký), thêm `pnpm.overrides.postcss >=8.5.23`. Kết quả hiện tại: **"No known vulnerabilities found"**. Lưu ý: override `postcss` ép phiên bản cho cây của Next; đã chạy lại toàn bộ test + build + e2e-smoke + security-smoke + Playwright sau thay đổi. CI chạy `pnpm audit --prod --audit-level=high` ở mỗi lần đẩy code.
- Secret: `scripts/guard/secrets.mjs` quét repo (có test), `.env*` nằm trong `.gitignore`; log không in token/mật khẩu (`log.test.ts`).
- Dự án đã là git repo nhưng **chưa bật Dependabot và chưa quét secret trong các commit cũ**; CI mới quét cây hiện tại.

## 7. Việc còn lại / rủi ro chấp nhận
| ID | Mức | Nội dung | Quyết định |
|---|---|---|---|
| SEC-2 | Thấp | Bộ quét IDOR tự sinh từ danh sách route | sau launch |
| SEC-3 | Thấp | Mở rộng test XSS sang trang admin, ghi chú báo lỗi/phản hồi, bảng xếp hạng | làm trước launch |
| SEC-4 | Trung bình | CSP `script-src` đang có `'unsafe-inline'` (đã xác nhận); chuyển sang nonce | chấp nhận có thời hạn hoặc làm trước launch |
| SEC-5 | **Trung bình** | Rate-limit trong bộ nhớ: **không hiệu quả khi chạy nhiều instance**, reset khi restart | chạy 1 instance hoặc chuyển sang kho chung trước khi scale |
| SEC-6 | Trung bình | Chưa có kiểm thử xâm nhập độc lập | khuyến nghị trước khi mở công chúng |
| SEC-7 | Thấp | Chưa xác nhận cookie `secure`/HSTS trên domain HTTPS thật | kiểm ở staging |

Mọi phát hiện ≥ Trung bình phải được xử lý hoặc **chủ sản phẩm chấp nhận bằng văn bản** (ghi tên + ngày dưới đây) trước launch:
- SEC-4: ______  · SEC-5: ______  · SEC-6: ______

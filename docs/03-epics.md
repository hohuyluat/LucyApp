# 03 · Danh sách Epic, phụ thuộc & kế hoạch (v3)

Giữ mã EPIC-00…06 cũ để không vỡ tham chiếu. **EPIC-07 đổi nghĩa** (từ Giải đấu tuần → Level & Tiến trình). Chi tiết Story + AC ở `stories/`; số điểm và danh sách đầy đủ ở `04-backlog.md` (sinh tự động). Cách phân loại từng story cũ (giữ/sửa/bỏ/làm sau) xem `05-scope-revision-v3.md`.

## 1. Bảng Epic

| Epic | Tên | Mục tiêu | Ưu tiên | Thay đổi so với bản trước |
|---|---|---|---|---|
| [EPIC-00](stories/EPIC-00-foundation.md) | Nền tảng & DevOps | Repo, CI, Mongo transaction, `app_config`, giám sát, **rào chắn không AI** | P0 | Thêm US-0.11; scheduler (0.9) → làm sau |
| [EPIC-01](stories/EPIC-01-auth-onboarding-profile.md) | Auth, Onboarding & Profile | Đăng ký/đăng nhập, quà tân thủ, hồ sơ, quyền dữ liệu | P0 | Bỏ bước giờ nhắc/Push; verify email, Push → làm sau |
| [EPIC-02](stories/EPIC-02-content-seeding.md) | Kho nội dung dựng sẵn (không AI) | Dựng kho bài từ nguồn mở + luật | P0 | **Viết lại hoàn toàn**: không LLM/TTS trả phí/ảnh AI; thêm giấy phép & ghi công |
| [EPIC-03](stories/EPIC-03-game-ui-roadmap-challenge.md) | 3D Game UI, Bản đồ vùng, Thẻ Thử Thách | UI 3D, zone map, luồng chặng, rương | P0/P1 | Bản đồ theo **vùng + level** (bỏ theo ngày); video thành tùy chọn P1; bỏ mở khóa/mở sớm |
| [EPIC-04](stories/EPIC-04-minigames-arena.md) | Mini-Games | 4 game từ dữ liệu có sẵn, server chấm lại | P0 | Dựng theo luật; loại câu thiếu dữ liệu tự bỏ; Arena → làm sau |
| [EPIC-05](stories/EPIC-05-srs-streak-reminder.md) | SRS, Streak & Nộp kết quả | SRS, streak, **một đường nộp ACID** | P0/P1 | Bỏ "hoàn thành ngày/mở khóa"; nhắc học (Push/Email theo giờ) → làm sau |
| [EPIC-06](stories/EPIC-06-wallet-shop-payment.md) | Ví Xu, Cửa hàng, Kho đồ, Tặng vật phẩm | Sổ cái Xu, định giá, mua, kho, trang bị, tặng | P0 | **Thêm** 6.13 (dịch vụ kho/tặng), 6.14 (danh mục & giá); **thanh toán/Pro/Kim cương → làm sau** |
| [EPIC-07](stories/EPIC-07-level-progression.md) | Level & Tiến trình vô hạn | XP→Level có trần, quà lên level, zone theo level, chọn bài ngẫu nhiên, trần Xu/ngày | P0 | **Thay thế** Giải đấu tuần |
| [EPIC-08](stories/EPIC-08-admin-content-ops.md) | Admin & Vận hành | Duyệt/sửa nội dung, báo lỗi, shop, điều chỉnh Xu/vật phẩm | P0/P1 | Clip Studio → P1; video health → làm sau; tra giao dịch → tra ví/kho |
| [EPIC-09](stories/EPIC-09-analytics-kpi.md) | Analytics & KPI | Sự kiện, KPI, dashboard | P0/P1 | KPI mới: hoàn thành bài, level, **sức khỏe kinh tế** (bỏ chuyển đổi trả phí) |
| [EPIC-10](stories/EPIC-10-pwa-compliance-hardening.md) | PWA, Pháp lý & Hardening | PWA, a11y, hiệu năng, pháp lý, bảo mật, E2E, beta, launch | P0/P1 | Bỏ phần thanh toán; thêm giấy phép nguồn dữ liệu |

## 2. Quy ước đọc Story
```
### US-x.y · Tiêu đề
> P0 | 5 | Phase 2 | deps: US-0.2, US-1.3 | trace: FR-01, BR-15
```
- **Ưu tiên:** P0 = cần cho Beta; P1 = cần cho Release (chia Tier B/C bên dưới); P2 = tùy chọn.
- **Điểm:** Fibonacci; **8 = nên cân nhắc tách** khi lập sprint.
- **Phase:** *đợt* theo thứ tự phụ thuộc (không phải tuần). **`Later` = làm sau** (thanh toán, nhắc học, Arena, bảng xếp hạng…) — thiết kế được giữ để không phải nghĩ lại.
- `scripts/build-backlog.py` kiểm: không có phụ thuộc vòng; không story nào phụ thuộc story ở phase muộn hơn; **P0 không phụ thuộc story ưu tiên thấp hơn**.

## 3. Đường găng

```
US-0.1 → 0.2 → 6.1 (ví Xu) → 6.13 (kho/tặng) → 7.2 (quà lên level) ─┐
US-0.4 → 4.1 (engine) + 7.1 (level) + 7.5 (trần Xu) ─────────────────┼→ 5.4 (nộp ACID) → 3.14 (luồng chặng) → V0
US-2.2 → 2.3 (nhập nguồn) → 2.11 (drills luật) → 2.6 (gom bài) → 7.3 (chọn bài ngẫu nhiên) ┘
US-6.14 (danh mục & giá) → 6.7 (cửa hàng) → 6.8 (kho đồ/trang bị)
```
**Đường găng ngoài code:** (1) **chốt nguồn dữ liệu và kiểm tra độ phủ thực tế** (US-2.2/2.3 — rủi ro R-01, quyết định sớm nhất ở tuần 1); (2) **biên soạn nghĩa tiếng Việt** (nếu không có nguồn mở tốt); (3) asset vật phẩm/Cú (OQ-06).

## 4. Quy mô, lát cắt V0 và cut line

### 4.1 Số liệu hiện tại (từ `04-backlog.md`)
| Phase | Story | P0 | P1 | Tổng điểm | Nội dung chính |
|---|---|---|---|---|---|
| Phase 1 | 25 | 104 | 0 | 104 | Nền tảng, auth cơ bản, kho nội dung (nhập nguồn, drills, gom bài), engine, level, ví Xu |
| Phase 2 | 30 | 127 | 11 | 138 | Game UI, thẻ từ, nộp ACID, quà lên level, chọn bài ngẫu nhiên, kho/tặng, admin duyệt |
| Phase 3 | 23 | 44 | 63 | 107 | 4 mini-game, cửa hàng + kho đồ, SRS, hồ sơ, analytics, PWA |
| Phase 4 | 14 | 14 | 37 | 51 | Hardening, pháp lý, nguồn dữ liệu, E2E, tải, launch |
| **Đang làm** | **92** | **289** | **111** | **400** | |
| Làm sau (`Later`) | 18 | — | 53 | 73 (gồm P2: 20) | Thanh toán/Pro, nhắc học, Push, Arena, bảng xếp hạng, verify email, video health |

### 4.2 Lát cắt dọc V0 — "kinh tế chạy được" (làm trước tiên)
Đúng thứ bạn cần: **cộng điểm → tính tiền vật phẩm → kho → tặng**, kèm chơi bài thật từ kho nội dung dựng sẵn.
- **45 story, 205 điểm:** US-0.1–0.4, 0.6, 0.7, 0.11 · 1.1, 1.3, 1.9, 1.12 · 2.1–2.4, 2.6, 2.7, 2.10, 2.11 · 3.1–3.6, 3.11, 3.12, 3.14, 3.15 · 4.1, 4.7, 4.8 · 5.1, 5.3, 5.4 · 6.1, 6.7, 6.8, 6.13, 6.14 · 7.1–7.5.
- Chưa có: onboarding 3D, bản đồ zone (dùng nút "Chơi ngay"), 4 mini-game (vòng chơi dùng câu `MEANING`), admin UI (publish bằng CLI), analytics, hồ sơ.
- **Điều kiện đạt:** một người chơi bắt đầu bài ngẫu nhiên → nộp 3 chặng → XP/Xu/Level đúng → lên level nhận Xu + vật phẩm đúng một lần → mua vật phẩm bằng Xu → xuất hiện trong kho → trang bị; sổ cái và kho luôn khớp; 20 request song song không tạo trùng; request giả không tăng điểm.

### 4.3 Thời gian (vận tốc *giả định* — đo lại sau 2 tuần đầu)
| Vận tốc | V0 (205đ) | Beta core: toàn bộ P0 (289đ) | P0 + Tier B (352đ) | Toàn bộ đang làm (400đ) |
|---|---|---|---|---|
| 25 điểm/tuần | ~8,2 tuần | ~11,6 tuần | ~14,1 tuần | ~16,0 tuần |
| 35 điểm/tuần | ~5,9 | ~8,3 | ~10,1 | ~11,4 |
| 45 điểm/tuần | ~4,6 | ~6,4 | ~7,8 | ~8,9 |
Kế hoạch 10 tuần của v2 chỉ khớp ở vận tốc ≥ 35–40 điểm/tuần. Không có số liệu thật để kết luận vận tốc; hãy chạy V0 và đo.

### 4.4 Cut line
| Tier | Nội dung | Điểm |
|---|---|---|
| **A — P0** | 65 story (gồm V0 + onboarding, zone map, 4 mini-game, SRS, admin duyệt, analytics, pháp lý, bảo mật, launch) | 289 |
| **B — P1 cốt lõi** | 14 story: US-0.5, 1.5, 1.8, 1.10, 5.7, 8.3, 8.6, 8.8, 9.2, 9.3, 10.1, 10.2, 10.3, 10.6 | 63 |
| **C — P1 cắt được nếu trễ** | 13 story: US-1.4 Google OAuth, 1.11, 2.9, 0.10, 3.9 + 3.10 + 8.4 (**toàn bộ video: 21đ**), 3.13, 5.10, 6.9, 8.7, 9.4, 10.7 | 48 |
| **Làm sau** | Thanh toán/Pro/Kim cương, nhắc học, Push, Arena, bảng xếp hạng, verify email, video health | 73 |
Gợi ý cắt đầu tiên: **video (Tier C)** vì thẻ hình + audio đã là mặc định và không cần công sức tuyển clip.

## 5. Việc song song (không phải code)
| Việc | Chủ | Hạn |
|---|---|---|
| **Chốt nguồn dữ liệu** (từ điển, câu ví dụ, audio, hình) và **chạy thử độ phủ** trên 450 từ | Chủ sản phẩm + Dev | Tuần 1–2 |
| Biên soạn danh sách 450 từ đầu + nghĩa Việt + zone/độ khó (US-2.2) | Chủ sản phẩm / content | Tuần 1–2 |
| Chốt asset Cú/vật phẩm (OQ-06) | Chủ sản phẩm | Trước US-6.8 |
| Duyệt tay 30 bài đầu (US-2.8) | Curator | Cuối Phase 2 |
| Rà giấy phép nguồn (US-2.12/10.9) + tư vấn pháp lý (US-10.4) | Chủ sản phẩm | Trước Release |
| Tuyển 50–100 người beta (US-10.8) | Chủ sản phẩm | Trước Beta |

## 6. Ma trận Epic ↔ Yêu cầu
- FR-01 → EPIC-01 · FR-02 → EPIC-03, 07 · FR-03 → EPIC-03 · FR-04 → EPIC-04 · FR-05 → EPIC-05 · FR-07, FR-08 → EPIC-06
- FR-09 → EPIC-07 · FR-10 → EPIC-08 · FR-11 → EPIC-09 · FR-13 → EPIC-10 · FR-14 → EPIC-00 · FR-15 → EPIC-02
- NFR-01…15 → xem `02-technical-spec.md` §8

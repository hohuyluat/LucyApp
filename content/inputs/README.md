# Đầu vào dựng kho nội dung (EPIC-02)

Tất cả nội dung phải đến từ **nguồn mở có giấy phép** hoặc **biên soạn tay**. Không dùng AI (rào chắn `scripts/guard/no-ai.mjs`).

| Tệp | Ai làm | Ghi chú |
|---|---|---|
| `wordlist.csv` | Chủ sản phẩm / người biên soạn | Danh sách từ + nghĩa Việt + vùng + độ khó. Mẫu: `wordlist.sample.csv`. Nghĩa Việt phải do người viết hoặc lấy từ nguồn có giấy phép (xem OQ-09). |
| `sentences.csv` (tuỳ chọn) | — | Cột: `word,en,vi,license,attribution`. |
| `tatoeba.sentences.tsv` + `tatoeba.links.tsv` (tuỳ chọn) | tải từ tatoeba.org | CC BY 2.0 FR. Tool tự gắn ghi công. |
| `dict.csv` (tuỳ chọn) | — | Cột: `word,phonetic,audio_url,license,attribution`. Không có → tool gọi dictionaryapi.dev (có cache + giới hạn tốc độ). |

## Quy trình
```
pnpm --filter web content build   --wordlist content/inputs/wordlist.csv --tatoeba   # → content/out/*.json + báo cáo
pnpm --filter web content load                                                       # nạp vào Mongo (bài chưa publish)
pnpm --filter web content qa                                                         # QA HTML/JSON
pnpm --filter web content review L001 --all-ok                                       # đánh dấu đã duyệt (checklist 7 mục)
pnpm --filter web content publish L001 --reason "lý do nếu QA = WARN"
pnpm --filter web content licenses                                                   # docs/content-sources.md
```
Chạy lại `build` an toàn: id bài/từ ổn định qua `content/out/lesson-map.json`.

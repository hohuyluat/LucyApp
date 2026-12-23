#!/usr/bin/env bash
# US-0.8: backup Mongo (mongodump nén gzip) → backups/lucy-YYYYmmdd-HHMMSS.archive.gz, giữ KEEP bản gần nhất.
# Dùng docker container `lucyapp-mongo-1` (dev) hoặc đặt MONGODUMP_URI để dump trực tiếp bằng mongodump trên host.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${MONGODB_DB:-lucyapp}"; KEEP="${KEEP:-14}"; DIR="${BACKUP_DIR:-backups}"
mkdir -p "$DIR"
OUT="$DIR/lucy-$(date +%Y%m%d-%H%M%S).archive.gz"
if [[ -n "${MONGODUMP_URI:-}" ]]; then
  mongodump --uri="$MONGODUMP_URI" --db="$DB" --archive="$OUT" --gzip
else
  docker exec "${MONGO_CONTAINER:-lucyapp-mongo-1}" mongodump --port 27027 --db="$DB" --archive --gzip > "$OUT"
fi
[[ -s "$OUT" ]] || { echo "✗ backup rỗng" >&2; rm -f "$OUT"; exit 1; }
echo "✓ $OUT ($(du -h "$OUT" | cut -f1))"
# xoay vòng: xóa bản cũ vượt KEEP (chỉ trong thư mục backup, đúng mẫu tên)
ls -1t "$DIR"/lucy-*.archive.gz 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do rm -f -- "$f"; echo "  xóa bản cũ $f"; done

#!/usr/bin/env bash
# US-0.8 #2: diễn tập khôi phục — nạp backup vào DB TẠM (không đụng DB thật), so số lượng + chạy đối soát ví, rồi xóa DB tạm.
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC_DB="${MONGODB_DB:-lucyapp}"; TMP_DB="lucy_restore_drill_$$"; C="${MONGO_CONTAINER:-lucyapp-mongo-1}"
FILE="${1:-$(ls -1t backups/lucy-*.archive.gz | head -1)}"
[[ -f "$FILE" ]] || { echo "Không có file backup (chạy scripts/ops/backup.sh trước)" >&2; exit 1; }
echo "→ khôi phục $FILE vào $TMP_DB"
START=$(date +%s)
docker exec -i "$C" mongorestore --quiet --port 27027 --gzip --archive --nsFrom="${SRC_DB}.*" --nsTo="${TMP_DB}.*" < "$FILE" >/dev/null
count() { docker exec "$C" mongosh --quiet --port 27027 --eval "db.getSiblingDB('$1').getCollection('$2').countDocuments({})"; }
FAIL=0
for col in users wallet_transactions lessons shop_items; do
  a=$(count "$SRC_DB" "$col"); b=$(count "$TMP_DB" "$col")
  echo "  $col: nguồn=$a, khôi phục=$b"
  # DB nguồn có thể đã tiến tới sau backup, nên chỉ yêu cầu bản khôi phục không rỗng khi nguồn có dữ liệu lúc backup
  [[ "$b" -gt 0 || "$a" -eq 0 ]] || FAIL=1
done
echo "→ đối soát ví trên bản khôi phục"
MONGODB_DB="$TMP_DB" pnpm --silent --filter web db:reconcile || FAIL=1
docker exec "$C" mongosh --quiet --port 27027 --eval "db.getSiblingDB('$TMP_DB').dropDatabase()" >/dev/null
echo "→ thời gian khôi phục: $(( $(date +%s) - START ))s (mục tiêu RTO < 30 phút)"
[[ $FAIL -eq 0 ]] && echo "✓ diễn tập khôi phục đạt" || { echo "✗ diễn tập khôi phục KHÔNG đạt" >&2; exit 1; }

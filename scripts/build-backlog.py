#!/usr/bin/env python3
"""Sinh docs/04-backlog.md và docs/backlog.csv từ docs/stories/EPIC-*.md và kiểm tra tính nhất quán.

Định dạng story:
  ### US-1.1 · Tiêu đề
  > P0 | 3 | Phase 1 | deps: US-0.2, US-1.12 | trace: FR-01, NFR-05

Chạy:  python3 scripts/build-backlog.py   (exit 1 nếu có lỗi)
"""
import csv, glob, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "docs")
HEAD = re.compile(r"^### (US-\d+\.\d+) · (.+)$")
META = re.compile(r"^> (P\d) \| (\d+) \| (Phase \d|Later|Post-MVP) \| deps: (.*?) \| trace: (.*)$")
PH = {"Phase 1": 1, "Phase 2": 2, "Phase 3": 3, "Phase 4": 4, "Later": 5, "Post-MVP": 6}
PHASES = list(PH)
EPIC_TITLE = re.compile(r"^# (EPIC-\d+) · (.+)$")

stories, errors = {}, []
for path in sorted(glob.glob(os.path.join(DOCS, "stories", "EPIC-*.md"))):
    epic, etitle, cur = None, None, None
    for ln, line in enumerate(open(path, encoding="utf8"), 1):
        line = line.rstrip("\n")
        m = EPIC_TITLE.match(line)
        if m:
            epic, etitle = m.group(1), re.sub(r" \*\(.*?\)\*", "", m.group(2))
        m = HEAD.match(line)
        if m:
            cur = m.group(1)
            if cur in stories:
                errors.append(f"{cur} trùng ({path}:{ln})")
            stories[cur] = dict(id=cur, title=m.group(2), epic=epic, epic_title=etitle,
                                file=os.path.basename(path), ac=0, meta=False)
            continue
        if cur and not stories[cur]["meta"]:
            m = META.match(line)
            if m:
                s = stories[cur]
                s.update(prio=m.group(1), pts=int(m.group(2)), phase=m.group(3),
                         deps=[d.strip() for d in m.group(4).split(",") if d.strip() and d.strip() != "—"],
                         trace=m.group(5), meta=True)
        if cur and re.match(r"^\d+\. ", line):
            stories[cur]["ac"] += 1
        # epic id of story must match numeric prefix
for s in stories.values():
    if not s["meta"]:
        errors.append(f"{s['id']}: thiếu/sai dòng metadata")
        continue
    if s["ac"] == 0:
        errors.append(f"{s['id']}: không có tiêu chí nghiệm thu")
    if s["pts"] not in (1, 2, 3, 5, 8, 13):
        errors.append(f"{s['id']}: điểm {s['pts']} không thuộc dãy Fibonacci")
    for d in s["deps"]:
        if d not in stories:
            errors.append(f"{s['id']}: phụ thuộc không tồn tại: {d}")
        elif stories[d]["meta"] and PH[stories[d]["phase"]] > PH[s["phase"]]:
            errors.append(f"{s['id']} ({s['phase']}) phụ thuộc {d} ({stories[d]['phase']}) — phase muộn hơn")
        elif s["prio"] == "P0" and stories[d]["meta"] and stories[d]["prio"] != "P0":
            errors.append(f"{s['id']} (P0) phụ thuộc {d} ({stories[d]['prio']}) — ưu tiên thấp hơn")

# chu trình
state = {}
def dfs(n, stack):
    if state.get(n) == 2: return
    if state.get(n) == 1:
        errors.append("Chu trình phụ thuộc: " + " → ".join(stack[stack.index(n):] + [n])); return
    state[n] = 1
    for d in stories[n].get("deps", []):
        if d in stories: dfs(d, stack + [n])
    state[n] = 2
for n in stories: dfs(n, [])

def key(s):
    a, b = s["id"][3:].split(".")
    return (int(a), int(b))
ordered = sorted(stories.values(), key=lambda s: (PH.get(s.get("phase", "Post-MVP"), 9), key(s)))

# CSV
with open(os.path.join(DOCS, "backlog.csv"), "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(["ID", "Epic", "Tiêu đề", "Ưu tiên", "Điểm", "Phase", "Phụ thuộc", "Truy vết", "Số AC", "File"])
    for s in ordered:
        w.writerow([s["id"], s["epic"], s["title"], s["prio"], s["pts"], s["phase"], ", ".join(s["deps"]), s["trace"], s["ac"], f"stories/{s['file']}"])

# Tổng hợp
by_phase = defaultdict(lambda: defaultdict(int)); by_epic = defaultdict(lambda: defaultdict(int))
for s in stories.values():
    by_phase[s["phase"]][s["prio"]] += s["pts"]; by_phase[s["phase"]]["n"] += 1
    by_epic[(s["epic"], s["epic_title"])][s["prio"]] += s["pts"]; by_epic[(s["epic"], s["epic_title"])]["n"] += 1

L = ["# 04 · Backlog tổng hợp", "",
     "> **Sinh tự động** bởi `scripts/build-backlog.py` từ `docs/stories/*.md` — không sửa tay. Import `backlog.csv` vào Jira/Linear/Notion.", "",
     f"**{len(stories)} story · {sum(s['pts'] for s in stories.values())} điểm · {sum(s['ac'] for s in stories.values())} tiêu chí nghiệm thu.**", "",
     "## Tổng điểm theo Phase", "", "| Phase | Số story | P0 | P1 | P2 | Tổng |", "|---|---|---|---|---|---|"]
for ph in PHASES:
    d = by_phase[ph]
    if d['n']: L.append(f"| {ph} | {d['n']} | {d['P0']} | {d['P1']} | {d['P2']} | {d['P0']+d['P1']+d['P2']} |")
tot = {p: sum(by_phase[ph][p] for ph in by_phase) for p in ("P0", "P1", "P2")}
L += [f"| **Tổng** | {len(stories)} | {tot['P0']} | {tot['P1']} | {tot['P2']} | {sum(tot.values())} |", "",
      "## Tổng điểm theo Epic", "", "| Epic | Số story | P0 | P1 | P2 | Tổng |", "|---|---|---|---|---|---|"]
for (e, t), d in sorted(by_epic.items()):
    L.append(f"| {e} · {t} | {d['n']} | {d['P0']} | {d['P1']} | {d['P2']} | {d['P0']+d['P1']+d['P2']} |")
L += ["", "## Danh sách theo Phase", ""]
last = None
for s in ordered:
    if s["phase"] != last:
        last = s["phase"]; L += ["", f"### {last}", "", "| ID | Epic | Tiêu đề | Ưu tiên | Điểm | Phụ thuộc |", "|---|---|---|---|---|---|"]
    L.append(f"| [{s['id']}](stories/{s['file']}) | {s['epic']} | {s['title']} | {s['prio']} | {s['pts']} | {', '.join(s['deps']) or '—'} |")
open(os.path.join(DOCS, "04-backlog.md"), "w", encoding="utf8").write("\n".join(L) + "\n")

print(f"{len(stories)} story, {sum(s['pts'] for s in stories.values())} điểm")
for ph in PHASES:
    d = by_phase[ph]; print(f"  {ph}: {d['n']} story  P0={d['P0']} P1={d['P1']} P2={d['P2']}")
if errors:
    print("\nLỖI:"); [print(" -", e) for e in errors]; sys.exit(1)
print("OK — không có lỗi nhất quán")

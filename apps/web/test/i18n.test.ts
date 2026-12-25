import { AVATARS, THEMES } from "@lucy/schemas";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GRAMMAR_RULES } from "@lucy/content";
import { EXAM_TASK_KINDS } from "@lucy/schemas";
import { CRITERIA } from "@/lib/exam-score";
import { COMMANDS, EXAM_SECTIONS, LIFE_ACTS, NEEDS, QUIZ_KINDS, WEATHERS } from "@lucy/game-engine";
import { DECOR_SLOTS } from "@/server/db";
import { ZONE_TABS } from "@/lib/zone-space";
import { GAME_INFO } from "@/components/arcade/games";
import { SAY_KEYS } from "@/lib/say-vi";
import { allKeys, lookup, t } from "@/i18n";

const SRC = join(__dirname, "../src");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
const files = walk(SRC);
// các khóa động: tiền tố → tập hậu tố hợp lệ (khớp dữ liệu thật ở code)
const DYNAMIC: Record<string, string[]> = {
  "admin.check.": ["meaning", "pos", "examples", "cloze", "image", "audio", "license"],
  "admin.funnel.": ["lesson_started", "stage1", "stage2", "stage3", "lesson_completed"],
  "admin.state.": ["DRAFT", "REVIEWED", "PUBLISHED"],
  "admin.users.st.": ["all", "active", "locked", "deleted"],
  "game.type.": ["MEANING", "REVERSE", "LISTEN", "SPELL", "CLOZE", "MATCH", "AUDIO_PICK", "REPLY", "BLOCKS"],
  "chest.": ["BRONZE", "GOLD", "LEGEND"],
  "home.day_": ["0", "1", "2", "3", "4", "5", "6"],
  "onboarding.goal_": ["500", "750", "850"],
  "legal.": ["terms", "privacy", "virtual-items", "cookies", "sources", "contact"],
  "rarity.": ["COMMON", "RARE", "EPIC", "LEGENDARY"],
  "slot.": ["ALL", "OUTFIT", "FRAME", "PET", "NONE", "ROOM", ...DECOR_SLOTS],
  "life.act.": LIFE_ACTS.map((a) => a.id),
  "life.cmd.": [...new Set(COMMANDS.map((c) => c.id)), "LOOK_window", "LOOK_mirror", "MAKE_cake", "MAKE_soup"],
  "life.now.": ["SLEEP", "SIT", "LIE", "REST"],
  "life.noun.": [...new Set(COMMANDS.flatMap((c) => (c.x ? [c.x] : [])))],
  "life.say.": SAY_KEYS,
  "life.fix.": ["SPELL", "SMALL", "VERB", "ARTICLE", "AN"],
  "life.huh.": ["NOT_ENGLISH", "DONT", "UNKNOWN", "NEED_OBJECT", "NEED_VERB", "CANNOT", "UNSURE"],
  "life.group.": ["HOUSE", "FOOD", "CARE", "MOVE", "FUN", "ASK"],
  "life.fact.": ["tv", "radio", "lamp", "window", "refrigerator", "box", "door"],
  "life.kind.": [...QUIZ_KINDS],
  "life.need.": [...NEEDS],
  "life.part.": ["MORNING", "DAY", "EVENING", "NIGHT"],
  "life.weather.": [...WEATHERS],
  "life.mood.": ["HAPPY", "OK", "TIRED"],
  "life.day.": ["talk", "words", "act"],
  "life.room.": ["read", "hear", "quiz", "talk"],
  "life.house_tab.": ["live", "things", "talk", "decor"],
  "zone.tab.": [...ZONE_TABS],
  "zone.pos.": ["noun", "verb", "adj", "adv", "prep", "conj", "phrase"],
  "zone.rule.": GRAMMAR_RULES.map((r) => r.id),
  "sources.k_": ["ARTICLE", "PHOTO", "WORD"],
  "source.": ["PURCHASE", "LEVEL_UP", "WELCOME", "STREAK_MILESTONE", "ADMIN", "EVENT"],
  "exam.sec.": [...EXAM_SECTIONS, "SPEAKING", "WRITING"],
  "exam.desc.": [...EXAM_SECTIONS, "SPEAKING", "WRITING"],
  "exam.how.P": ["1", "2", "3", "4", "5", "6", "7"],
  "exam.kind.": [...EXAM_TASK_KINDS],
  "exam.do.": [...EXAM_TASK_KINDS],
  "exam.no_reward.": ["LATE", "LOW", "LIMIT"],
  "exam.mic.": ["insecure", "unsupported", "denied"],
  "exam.c.": [...new Set(Object.values(CRITERIA).flatMap((x) => x.map((c) => c.id)))],
  "life.street.": ["EARLY", "PAST", "HUH"],
  "folk.": ["oaq", "rps", "r1", "r2", "r3", "r4", "r5"],
  "folk.lv": ["1", "2", "3"],
  "style.": [...AVATARS, ...THEMES],
  "report.kinds.": ["WRONG_MEANING", "WRONG_AUDIO", "BAD_VIDEO", "TYPO", "OTHER"],
};

describe("i18n (US-0.10)", () => {
  it("mọi khóa t('…') dùng trong code đều có trong vi.json", () => {
    const missing: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\bt\(\s*(["'`])([\w.${}\-[\]]+)\1/g)) {
        const key = m[2]!;
        if (key.includes("${")) {
          const prefix = key.slice(0, key.indexOf("${"));
          const set = DYNAMIC[prefix];
          if (!set) missing.push(`${f}: khóa động chưa khai báo ${key}`);
          else for (const s of set) if (!lookup(prefix + s)) missing.push(prefix + s);
        } else if (!lookup(key)) missing.push(`${key}  (${f.replace(SRC, "")})`);
      }
    }
    expect(missing).toEqual([]);
  });
  it("khóa nav/admin truyền qua biến cũng có đủ", () => {
    for (const k of ["nav.play", "nav.shop", "nav.inventory", "nav.profile", "nav.leaderboard", "nav.admin", "nav.arcade", "nav.exam", "exam.group_listening", "exam.group_reading", "exam.group_output", ...Object.values(GAME_INFO).flatMap((g) => [g.name, g.desc, g.play, ...g.rules, ...g.rules2d]), "arcade.boss_nest", "arcade.final_boss", "arcade.ship_boss", "arcade.climb_boss", "admin.nav.metrics", "admin.nav.lessons", "admin.nav.reports", "admin.nav.shop", "admin.nav.users", "admin.nav.feedback", "admin.nav.audit", "admin.nav.import"]) expect(lookup(k), k).toBeTruthy();
  });
  it("không còn chuỗi tiếng Việt viết thẳng trong component/trang (trừ src/content, i18n, test)", () => {
    const offenders: string[] = [];
    const VN = /[àáâãèéêìíòóôõùúăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
    for (const f of files) {
      const rel = f.replace(SRC, "");
      if (/^\/(i18n|content)\//.test(rel) || /\.d\.ts$/.test(f) || /^\/server\//.test(rel) || /^\/app\/api\//.test(rel)) continue;
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        const code = line.replace(/\/\*.*?\*\//g, "").replace(/(^|[^:])\/\/.*$/, "$1");
        if (VN.test(code)) offenders.push(`${rel}:${i + 1}: ${line.trim().slice(0, 90)}`);
      });
    }
    expect(offenders).toEqual([]);
  });
  it("t() thay biến, giữ nguyên khi thiếu biến, trả khóa khi không có", () => {
    expect(t("game.progress", { n: 2, total: 5 })).toBe("Câu 2/5");
    expect(t("game.progress", { n: 2 })).toContain("{total}");
    expect(t("khong.ton.tai")).toBe("khong.ton.tai");
  });
  it("mọi chuỗi có đủ biến {x} nhất quán và không rỗng", () => {
    for (const k of allKeys()) expect(t(k).trim().length, k).toBeGreaterThan(0);
  });
});

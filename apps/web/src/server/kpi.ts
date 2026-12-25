import type { Database } from "./db";
import { addDays, daysBetween } from "@lucy/game-engine";

/** Sự kiện chứng tỏ người chơi có học hôm đó. */
const ACTIVE_EVENTS = ["lesson_started", "stage_completed", "review_finished", "exam_finished", "life_finished", "arcade_finished"];

export interface KpiRange { from: string; to: string }
export interface Ratio { value: number | null; n: number; low_sample: boolean }
const ratio = (num: number, den: number): Ratio => ({ value: den ? num / den : null, n: den, low_sample: den < 30 });
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]! : null);

export interface Kpis {
  range: KpiRange;
  completion_rate: Ratio;
  lessons_per_active_user_day: Ratio;
  /** quay lại học bằng bất kỳ cách nào: bài, ôn tập, nói chuyện/đề phòng, game */
  retention: { d1: Ratio; d7: Ratio; d30: Ratio };
  /** chỉ tính người quay lại mở bài học */
  retention_lesson: { d1: Ratio; d7: Ratio; d30: Ratio };
  funnel: { lesson_started: number; stage1: number; stage2: number; stage3: number; lesson_completed: number };
  level_distribution: { total: number; lv5: Ratio; lv10: Ratio; max: Ratio };
  economy: { coins_earned: number; coins_spent: number; buyers_7d: Ratio; cap_hit_rate: Ratio; median_days_to_first_purchase: number | null };
  video_fallback_rate: Ratio;
  daily: { date: string; started: number; completed: number }[];
  top_wrong_words: { word_id: string; wrong: number; total: number }[];
  top_reported_words: { word_id: string; open: number }[];
}

/**
 * US-9.2 — định nghĩa đúng PRD §4.1. Ngày = ngày lịch LOCAL của user (đã lưu `local_date` trên sự kiện).
 *  - Hoàn thành bài = lesson_completed ÷ lesson_started (cùng ngày lịch local)
 *  - Retention Dn: cohort theo signup_completed; "quay lại" = có hoạt động học (ACTIVE_EVENTS) đúng ngày +n; retention_lesson chỉ tính lesson_started
 *  - Bài/người hoạt động/ngày = lesson_completed ÷ (user, ngày) có lesson_started
 */
export async function computeKpis(db: Database, range: KpiRange, opts: { cohortFrom?: string; cohortTo?: string; maxLevel: number } = { maxLevel: 30 }): Promise<Kpis> {
  const { c } = db;
  const ev = c.analytics_events;
  const inRange = { local_date: { $gte: range.from, $lte: range.to } };

  const started = await ev.aggregate<{ _id: { u: unknown; d: string }; n: number }>([{ $match: { name: "lesson_started", ...inRange } }, { $group: { _id: { u: "$user_id", d: "$local_date" }, n: { $sum: 1 } } }]).toArray();
  const completed = await ev.aggregate<{ _id: { u: unknown; d: string }; n: number }>([{ $match: { name: "lesson_completed", ...inRange } }, { $group: { _id: { u: "$user_id", d: "$local_date" }, n: { $sum: 1 } } }]).toArray();
  const sumN = (xs: { n: number }[]) => xs.reduce((a, x) => a + x.n, 0);
  const startedN = sumN(started), completedN = sumN(completed);

  // funnel
  const stageCounts = await ev.aggregate<{ _id: number; n: number }>([{ $match: { name: "stage_completed", ...inRange } }, { $group: { _id: "$props.stage", n: { $sum: 1 } } }]).toArray();
  const st = (i: number) => stageCounts.find((x) => x._id === i)?.n ?? 0;

  // daily series
  const days = new Map<string, { started: number; completed: number }>();
  for (const s of started) days.set(s._id.d, { started: (days.get(s._id.d)?.started ?? 0) + s.n, completed: days.get(s._id.d)?.completed ?? 0 });
  for (const s of completed) days.set(s._id.d, { started: days.get(s._id.d)?.started ?? 0, completed: (days.get(s._id.d)?.completed ?? 0) + s.n });

  // retention theo cohort đăng ký
  const cohortFrom = opts.cohortFrom ?? range.from, cohortTo = opts.cohortTo ?? range.to;
  const signups = await ev.find({ name: "signup_completed", local_date: { $gte: cohortFrom, $lte: cohortTo } }, { projection: { user_id: 1, local_date: 1 } }).toArray();
  const plays = await ev.find({ name: { $in: ACTIVE_EVENTS }, user_id: { $in: signups.map((s) => s.user_id) } }, { projection: { name: 1, user_id: 1, local_date: 1 } }).toArray();
  const daysOf = (ps: typeof plays) => new Set(ps.map((p) => `${p.user_id}|${p.local_date}`));
  const activeDays = daysOf(plays), lessonDays = daysOf(plays.filter((p) => p.name === "lesson_started"));
  const today = range.to;
  const ret = (n: number, seen: Set<string>): Ratio => {
    // chỉ tính user đã đủ n ngày tính tới `to` (tránh thiên lệch)
    const elig = signups.filter((s) => daysBetween(s.local_date as string, today) >= n);
    return ratio(elig.filter((s) => seen.has(`${s.user_id}|${addDays(s.local_date as string, n)}`)).length, elig.length);
  };

  // level
  const users = await c.users.find({ deleted_at: null }, { projection: { level: 1, created_at: 1 } }).toArray();
  const lvl = (pred: (l: number) => boolean) => ratio(users.filter((u) => pred(u.level)).length, users.length);

  // kinh tế
  const from = new Date(range.from + "T00:00:00Z"), to = new Date(range.to + "T23:59:59Z");
  const wt = await c.wallet_transactions.aggregate<{ _id: string; sum: number }>([{ $match: { created_at: { $gte: from, $lte: to }, type: { $nin: ["ADMIN_ADJUST", "REFUND_DUPLICATE_GIFT"] } } }, { $group: { _id: { $cond: [{ $gt: ["$amount", 0] }, "earn", "spend"] }, sum: { $sum: "$amount" } } }]).toArray();
  const earned = wt.find((x) => x._id === "earn")?.sum ?? 0;
  const spent = -(wt.find((x) => x._id === "spend")?.sum ?? 0);
  const buys = await c.wallet_transactions.aggregate<{ _id: unknown; first: Date }>([{ $match: { type: "SPEND_SHOP" } }, { $group: { _id: "$user_id", first: { $min: "$created_at" } } }]).toArray();
  const firstBuy = new Map(buys.map((b) => [String(b._id), b.first]));
  const cohortUsers = users.filter((u) => u.created_at >= from && u.created_at <= to);
  const buyers7 = cohortUsers.filter((u) => { const f = firstBuy.get(String(u._id)); return f && f.getTime() - u.created_at.getTime() <= 7 * 86400_000; }).length;
  const daysToFirst = cohortUsers.map((u) => { const f = firstBuy.get(String(u._id)); return f ? Math.max(0, Math.floor((f.getTime() - u.created_at.getTime()) / 86400_000)) : null; }).filter((x): x is number => x !== null);
  const capHits = await ev.aggregate<{ _id: { u: unknown; d: string } }>([{ $match: { name: "coin_cap_reached", ...inRange } }, { $group: { _id: { u: "$user_id", d: "$local_date" } } }]).toArray();

  // video fallback: fallback ÷ thẻ có clip
  const clipViews = await ev.countDocuments({ name: "word_card_viewed", "props.has_clip": true, ...inRange });
  const fallbacks = await ev.countDocuments({ name: "video_fallback_shown", ...inRange });

  // từ sai nhiều / báo lỗi nhiều
  const wrong = await ev.aggregate<{ _id: string; wrong: number; total: number }>([
    { $match: { name: { $in: ["quiz_answered", "minigame_answered"] }, ...inRange } },
    { $group: { _id: "$props.word_id", wrong: { $sum: { $cond: [{ $eq: ["$props.correct", false] }, 1, 0] } }, total: { $sum: 1 } } },
    { $match: { _id: { $ne: null } } }, { $sort: { wrong: -1 } }, { $limit: 10 },
  ]).toArray();
  const reported = await c.content_reports.aggregate<{ _id: string; open: number }>([{ $match: { status: "OPEN" } }, { $group: { _id: "$word_id", open: { $sum: 1 } } }, { $sort: { open: -1 } }, { $limit: 10 }]).toArray();

  return {
    range,
    completion_rate: ratio(completedN, startedN),
    lessons_per_active_user_day: ratio(completedN, started.length),
    retention: { d1: ret(1, activeDays), d7: ret(7, activeDays), d30: ret(30, activeDays) },
    retention_lesson: { d1: ret(1, lessonDays), d7: ret(7, lessonDays), d30: ret(30, lessonDays) },
    funnel: { lesson_started: startedN, stage1: st(0), stage2: st(1), stage3: st(2), lesson_completed: completedN },
    level_distribution: { total: users.length, lv5: lvl((l) => l >= 5), lv10: lvl((l) => l >= 10), max: lvl((l) => l >= opts.maxLevel) },
    economy: { coins_earned: earned, coins_spent: spent, buyers_7d: ratio(buyers7, cohortUsers.length), cap_hit_rate: ratio(capHits.length, started.length), median_days_to_first_purchase: median(daysToFirst) },
    video_fallback_rate: ratio(fallbacks, clipViews),
    daily: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v })),
    top_wrong_words: wrong.map((w) => ({ word_id: w._id, wrong: w.wrong, total: w.total })),
    top_reported_words: reported.map((r) => ({ word_id: r._id, open: r.open })),
  };
}

/** Lưu tổng hợp theo ngày (chạy lại/backfill cho khoảng ngày bất kỳ). */
export async function aggregateRange(db: Database, from: string, to: string, maxLevel: number): Promise<number> {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const k = await computeKpis(db, { from: d, to: d }, { maxLevel });
    await db.c.kpi_daily.updateOne({ date: d } as never, { $set: { date: d, kpis: k, computed_at: new Date() } }, { upsert: true });
    n++;
  }
  return n;
}

export function kpiToCsv(k: Kpis): string {
  const r = (x: Ratio) => (x.value === null ? "" : (x.value * 100).toFixed(1) + "%");
  const rows: (string | number)[][] = [
    ["metric", "value", "n"],
    ["completion_rate", r(k.completion_rate), k.completion_rate.n], ["retention_d1", r(k.retention.d1), k.retention.d1.n], ["retention_d7", r(k.retention.d7), k.retention.d7.n],
    ["retention_d30", r(k.retention.d30), k.retention.d30.n], ["retention_lesson_d1", r(k.retention_lesson.d1), k.retention_lesson.d1.n], ["retention_lesson_d7", r(k.retention_lesson.d7), k.retention_lesson.d7.n], ["lessons_per_active_user_day", k.lessons_per_active_user_day.value?.toFixed(2) ?? "", k.lessons_per_active_user_day.n],
    ["coins_earned", k.economy.coins_earned, ""], ["coins_spent", k.economy.coins_spent, ""], ["buyers_7d", r(k.economy.buyers_7d), k.economy.buyers_7d.n],
    ["cap_hit_rate", r(k.economy.cap_hit_rate), k.economy.cap_hit_rate.n], ["level_5+", r(k.level_distribution.lv5), k.level_distribution.total], ["level_10+", r(k.level_distribution.lv10), k.level_distribution.total],
    ["level_max", r(k.level_distribution.max), k.level_distribution.total], ["video_fallback_rate", r(k.video_fallback_rate), k.video_fallback_rate.n],
  ];
  return rows.map((x) => x.join(",")).join("\n") + "\n";
}

/** Màu thẻ KPI so với mục tiêu PRD §4.1 */
export function kpiStatus(metric: "completion" | "d1" | "d7" | "d30" | "lessons" | "buyers", v: Ratio | number | null): "green" | "yellow" | "red" | "unknown" {
  const x = typeof v === "number" ? v : v?.value ?? null;
  if (x === null) return "unknown";
  const target = { completion: 0.6, d1: 0.4, d7: 0.2, d30: 0.1, lessons: 1.5, buyers: 0.5 }[metric];
  return x >= target ? "green" : x >= target * 0.8 ? "yellow" : "red";
}

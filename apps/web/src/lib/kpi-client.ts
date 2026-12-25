/** Kiểu + ngưỡng màu KPI cho UI (khớp PRD §4.1); logic tính nằm ở server (src/server/kpi.ts). */
export interface Ratio { value: number | null; n: number; low_sample: boolean }
export interface Kpis {
  range: { from: string; to: string };
  completion_rate: Ratio; lessons_per_active_user_day: Ratio;
  retention: { d1: Ratio; d7: Ratio; d30: Ratio };
  retention_lesson: { d1: Ratio; d7: Ratio; d30: Ratio };
  funnel: { lesson_started: number; stage1: number; stage2: number; stage3: number; lesson_completed: number };
  level_distribution: { total: number; lv5: Ratio; lv10: Ratio; max: Ratio };
  economy: { coins_earned: number; coins_spent: number; buyers_7d: Ratio; cap_hit_rate: Ratio; median_days_to_first_purchase: number | null };
  video_fallback_rate: Ratio;
  daily: { date: string; started: number; completed: number }[];
  top_wrong_words: { word_id: string; wrong: number; total: number }[];
  top_reported_words: { word_id: string; open: number }[];
}
const TARGET = { completion: 0.6, d1: 0.4, d7: 0.2, d30: 0.1, lessons: 1.5, buyers: 0.5 } as const;
export function kpiStatusClient(m: keyof typeof TARGET, r: Ratio): "green" | "yellow" | "red" | "unknown" {
  if (r.value === null) return "unknown";
  return r.value >= TARGET[m] ? "green" : r.value >= TARGET[m] * 0.8 ? "yellow" : "red";
}

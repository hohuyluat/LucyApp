"use client";
import Link from "next/link";
import { t } from "@/i18n";
import type { Study } from "@/lib/api";
import { Art } from "@/components/ui/Art";

/** Hai việc học mỗi ngày: ôn hết từ đến hạn, rồi học từ mới. */
export function StudyPlan({ study: s }: { study: Study }) {
  const pct = Math.min(100, Math.round((s.new_today / s.new_goal) * 100));
  return (
    <div className="flex flex-col gap-2 text-sm">
      {s.behind && <p className="font-bold" style={{ color: "var(--warn)" }}>{t("review.plan_behind")}</p>}
      <div className="flex items-center gap-2 min-h-[44px]">
        <Art emoji={s.due ? "🧠" : "✅"} size={26} />
        <span className="flex-1 font-bold">{s.due ? t("review.plan_due", { n: s.due }) : t("review.plan_due_done")}</span>
        {s.due > 0 && <Link href="/review" className="btn3d sm pink">{t("review.plan_go")}</Link>}
      </div>
      <div className="flex items-center gap-2">
        <Art emoji={pct >= 100 ? "✅" : "📖"} size={26} />
        <span className="flex-1 min-w-0"><b>{t("review.plan_new", { a: s.new_today, b: s.new_goal })}</b><span className="bar ok !h-2 mt-1 block" aria-hidden><i style={{ width: `${pct}%` }} /></span></span>
      </div>
    </div>
  );
}

export function WordStats({ study: s }: { study: Study }) {
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {([[t("review.mastered"), s.mastered, "var(--brand)"], [t("review.learning"), s.learning, "var(--ink)"], [t("review.hard"), s.hard, "var(--warn)"]] as const).map(([label, n, color]) => (
          <div key={label} className="card inset !px-1 flex flex-col-reverse whitespace-nowrap"><dt className="text-sm muted">{label}</dt><dd className="text-2xl font-black" style={{ color }}>{n}</dd></div>
        ))}
      </dl>
      <p className="text-xs muted">{t("review.mastered_hint")}</p>
    </>
  );
}

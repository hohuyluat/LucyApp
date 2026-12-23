"use client";
import { t } from "@/i18n";
import { setViewPref } from "@/lib/view3d";

/** Nút đổi 2D/3D (nhớ theo thiết bị). Chỉ hiện khi máy chạy được 3D. */
export function ViewToggle({ on }: { on: boolean }) {
  return (
    <div className="view-toggle" role="group" aria-label={t("world.view")}>
      {(["2d", "3d"] as const).map((v) => <button key={v} type="button" className={`arcade-chip ${on === (v === "3d") ? "on" : ""}`} aria-pressed={on === (v === "3d")} onClick={() => setViewPref(v)}>{v.toUpperCase()}</button>)}
    </div>
  );
}

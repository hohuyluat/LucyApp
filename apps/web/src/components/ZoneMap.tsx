"use client";
import { t } from "@/i18n";
import { Art } from "./ui/Art";

export interface ZoneInfo { zone_id: string; name_vi: string; min_level: number; unlocked: boolean; lesson_count: number; played?: number }
const ICON: Record<string, string> = { OFFICE: "🏢", LOGISTICS: "📦", AIRPORT: "✈️", HOTEL: "🏨", RESTAURANT: "🍽️", SHOPPING: "🛍️", HEALTH: "🩺", INTERVIEW: "🎤", TOEIC: "🏆" };

/**
 * US-3.8: danh sách vùng. Chỉ vùng ĐÃ CÓ BÀI hiện thành thẻ lớn (có thanh tiến độ); vùng chưa có bài / đang khóa
 * gom thành các nhãn nhỏ "Sắp mở" ở cuối để người chơi không phải lướt qua nhiều ô trống.
 */
export function ZoneMap({ zones, busy, onPick, myLevel, current }: { zones: ZoneInfo[]; busy: boolean; onPick: (zone: string) => void; myLevel: number; current?: string | null }) {
  const live = zones.filter((z) => z.lesson_count > 0).sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.lesson_count - a.lesson_count);
  const later = zones.filter((z) => z.lesson_count === 0);
  return (
    <div className="flex flex-col gap-4">
      <ol className="zone-list" aria-label={t("home.zones")}>
        {live.map((z) => {
          const playable = z.unlocked;
          const active = playable && current === z.zone_id;
          const played = z.played ?? 0;
          return (
            <li key={z.zone_id}>
              <button className={`zone-node ${!playable ? "locked" : active ? "current" : ""}`} style={{ ["--zc" as string]: `var(--zone-${z.zone_id.toLowerCase()}, var(--violet))` }} disabled={!playable || busy} onClick={() => onPick(z.zone_id)}>
                <span className="ico" aria-hidden><Art emoji={ICON[z.zone_id] ?? "🗺️"} size={46} className={playable ? "" : "dim"} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block font-extrabold text-lg">{z.name_vi}</span>
                  <span className="block text-sm muted">{!playable ? t("home.unlock_at", { lv: z.min_level }) : `${t("home.lessons_n", { n: z.lesson_count })}${played ? ` · ${t("home.zone_progress", { a: played, b: z.lesson_count })}` : ""}`}</span>
                  {playable && z.lesson_count > 0 && <span className="bar gold zbar block" aria-hidden><i style={{ width: `${Math.round((played / z.lesson_count) * 100)}%` }} /></span>}
                </span>
                {active && <span className="pill text-xs" style={{ color: "var(--info)" }}>{t("home.current")}</span>}
                {playable && <span aria-hidden className="zone-go"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></span>}
                {!playable && <Art emoji="🔒" size={28} />}
                {!playable && <span className="sr-only">{t("home.zone_locked_hint", { lv: z.min_level, now: myLevel })}</span>}
                {playable && <span className="sr-only">{t("home.zone_play_hint")}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {later.length > 0 && (
        <div>
          <h3 className="text-sm font-extrabold muted mb-2">{t("home.coming_title")}</h3>
          <ul className="teaser-grid">
            {later.map((z) => <li key={z.zone_id} className="teaser"><Art emoji={ICON[z.zone_id] ?? "🗺️"} size={20} className="dim" />{z.name_vi}<span className="sr-only"> — {t("home.soon")}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

"use client";
import { AVATARS, THEMES } from "@lucy/schemas";
import { t } from "@/i18n";
import type { Style } from "@/lib/style";
import { Mascot } from "./ui/Mascot";

/** Chọn nhân vật nam/nữ và tông màu chủ đạo. Dùng ở Hồ sơ và ở bước đầu của người mới. */
export function StylePicker({ value, onPick, disabled }: { value: Style; onPick: (s: Partial<Style>) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t("style.avatar")}>
        {AVATARS.map((a) => (
          <button key={a} type="button" role="radio" aria-checked={value.avatar === a} aria-label={t(`style.${a}`)} disabled={disabled} className="style-card" onClick={() => value.avatar !== a && onPick({ avatar: a })}>
            <Mascot avatar={a} mood={value.avatar === a ? "happy" : "idle"} size={92} /><b>{t(`style.${a}`)}</b>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 justify-center" role="radiogroup" aria-label={t("style.theme")}>
        {THEMES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={value.theme === c} disabled={disabled} className="style-dot" onClick={() => value.theme !== c && onPick({ theme: c })}>
            <i data-c={c} aria-hidden />{t(`style.${c}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

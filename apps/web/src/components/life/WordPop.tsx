"use client";
import { useEffect } from "react";
import { t } from "@/i18n";
import type { LifeWord } from "@/lib/life";
import { speak } from "@/lib/speech";
import { Art } from "@/components/ui/Art";
import { Icon } from "@/components/ui/Icon";

/** Thẻ từ hiện ra khi chạm vào một vật hoặc làm một việc: hình, từ, phiên âm, nghĩa, câu ví dụ; tự đọc to. */
export function WordPop({ w, onClose, title }: { w: LifeWord; onClose: () => void; title?: string }) {
  useEffect(() => { speak(w.word); }, [w.word]);
  return (
    <div className="life-word" role="status">
      {w.emoji && <span className="topic-emoji"><Art emoji={w.emoji} size={56} /></span>}
      <div className="min-w-0 flex-1">
        {title && <p className="text-sm font-bold" style={{ color: "var(--warn)" }}>{title}</p>}
        <p><b lang="en" className="text-xl">{w.word}</b> {w.phonetic && <span lang="en" className="muted text-sm">{w.phonetic}</span>}</p>
        <p className="font-bold">{w.meaning_vi} <span className="muted text-sm font-normal">({t(`zone.pos.${w.pos}`)})</span></p>
        {w.example && <p className="text-sm mt-1"><span lang="en">{w.example.en}</span><span className="block muted">{w.example.vi}</span></p>}
      </div>
      <div className="flex flex-col gap-1">
        <button type="button" className="icon-btn" aria-label={t("common.close")} onClick={onClose}><Icon name="x" size={20} /></button>
        <button type="button" className="icon-btn" aria-label={t("zone.listen", { w: w.word })} onClick={() => speak(w.example ? `${w.word}. ${w.example.en}` : w.word)}><Icon name="speaker" size={20} /></button>
      </div>
    </div>
  );
}

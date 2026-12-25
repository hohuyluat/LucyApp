"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Word } from "@lucy/schemas";
import { t } from "@/i18n";
import { playWord, nextRate, getRate, speakText } from "@/lib/audio";
import { trackClient } from "@/lib/events";
import { GameButton } from "@/components/ui/GameButton";
import { Art } from "@/components/ui/Art";

const POS_COLOR: Record<string, string> = { noun: "var(--sky)", verb: "var(--mint)", adj: "var(--butter)", adv: "var(--zone-interview)", prep: "var(--zone-hotel)", conj: "var(--zone-health)", phrase: "var(--zone-restaurant)" };
export type FallbackReason = "ERROR" | "TIMEOUT" | "OFFLINE" | "BLOCKED" | "BROKEN";
// 2/5: tham số/HTML5; 100: video bị xóa/riêng tư; 101/150/152: chủ video cấm nhúng; 153: lỗi cấu hình player (thiếu Referer/nhúng bị hạn chế)
const YT_ERRORS = new Set([2, 5, 100, 101, 150, 152, 153]);
const YT_BLOCKED = new Set([101, 150, 152, 153]);
const seenFallback = new Set<string>(); // mỗi (word_id, reason) tối đa một sự kiện/phiên

/** US-3.11: hiển thị mặc định của thẻ từ — hình (emoji/ảnh/thẻ chữ theo loại từ) + nút âm thanh. Thiếu hình/audio vẫn không vỡ. */
export function MediaCard({ word, sfx = true, size = "lg" }: { word: Word; sfx?: boolean; size?: "sm" | "lg" }) {
  const [imgOk, setImgOk] = useState(true);
  const img = word.image;
  const px = size === "lg" ? 184 : 64;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="stage-art w-full" style={{ minHeight: px + 32 }}>
      {img.kind === "EMOJI" ? (
        <div className={size === "lg" ? "bob" : ""}><Art emoji={img.emoji} size={px} /></div>
      ) : img.kind === "PHOTO" && imgOk ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img.url} alt="" width={px} height={px} loading="lazy" decoding="async" onError={() => setImgOk(false)} style={{ width: px, height: px, objectFit: "cover", borderRadius: 16, background: "var(--card-2)" }} />
      ) : (
        <div aria-hidden style={{ width: px, height: px, borderRadius: 16, background: POS_COLOR[word.pos] ?? "var(--track)", color: "var(--ink)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: px * 0.26, padding: 6, textAlign: "center", overflow: "hidden" }}>{word.word}</div>
      )}
      </div>
      <GameButton variant="purple" className="px-8" onClick={() => { if (!playWord(word, sfx)) speakText(word.word); }} aria-label={t("card.listen_word", { word: word.word })}><Art emoji="🔊" size={22} />{t("card.listen")}</GameButton>
    </div>
  );
}

/** US-3.9: player YouTube nhúng (nocookie), không có phần tử nào phủ lên. Lỗi/chưa sẵn sàng sau 2 giây/offline → onFallback(reason). */
export function ChallengeFrame({ word, onFallback }: { word: Word; onFallback: (r: FallbackReason) => void }) {
  const clip = word.video_clip!;
  const frame = useRef<HTMLIFrameElement>(null);
  const [run, setRun] = useState(0);
  const [muted, setMuted] = useState(true);
  const ready = useRef(false);
  const fb = useCallback((r: FallbackReason) => {
    const k = `${word.word_id}|${r}`;
    if (!seenFallback.has(k)) { seenFallback.add(k); trackClient("video_fallback_shown", { word_id: word.word_id, reason: r }); }
    onFallback(r);
  }, [word.word_id, onFallback]);

  useEffect(() => {
    if (clip.health.status === "BROKEN") { fb("BROKEN"); return; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) { fb("OFFLINE"); return; }
    ready.current = false;
    const timer = setTimeout(() => { if (!ready.current) fb("TIMEOUT"); }, 2000);
    const onMsg = (e: MessageEvent) => {
      if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
      let d: { event?: string; info?: unknown } | null = null;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d?.event === "onReady" || d?.event === "initialDelivery" || d?.event === "infoDelivery" || d?.event === "onStateChange") { ready.current = true; }
      if (d?.event === "onError" && YT_ERRORS.has(Number(d.info))) fb(YT_BLOCKED.has(Number(d.info)) ? "BLOCKED" : "ERROR");
    };
    window.addEventListener("message", onMsg);
    return () => { clearTimeout(timer); window.removeEventListener("message", onMsg); };
  }, [clip.health.status, fb, run]);

  if (clip.health.status === "BROKEN") return null;
  const src = `https://www.youtube-nocookie.com/embed/${clip.youtube_id}?start=${Math.floor(clip.start_sec)}&end=${Math.ceil(clip.end_sec)}&rel=0&playsinline=1&modestbranding=1&enablejsapi=1&cc_load_policy=0${run > 0 ? "&autoplay=1" : ""}${muted ? "&mute=1" : ""}`;
  return (
    <div>
      <div style={{ border: "5px solid var(--butter)", borderBottomWidth: 10, background: "var(--card-2)", borderRadius: 16, padding: 6 }}>
        <div style={{ position: "relative", aspectRatio: "16 / 9", background: "var(--ink)", borderRadius: 8, overflow: "hidden" }}>
          <iframe
            key={run} ref={frame} src={src} title={t("video.title", { word: word.word })} loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin"
            // `load` bắn cả khi trang lỗi (bị chặn/offline) nên KHÔNG coi là sẵn sàng; chỉ bắt tay "listening" và chờ YouTube trả lời
            onLoad={() => { frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); }}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
          />
        </div>
      </div>
      <div className="flex gap-2 mt-2 justify-center">
        <GameButton variant="alt" size="sm" onClick={() => setRun((n) => n + 1)}>↻ {t("video.loop", { s: Math.round(clip.end_sec - clip.start_sec) })}</GameButton>
        <GameButton variant="alt" size="sm" onClick={() => { setMuted((m) => !m); setRun((n) => n + 1); }}>{muted ? `🔈 ${t("video.unmute")}` : `🔇 ${t("video.mute")}`}</GameButton>
      </div>
    </div>
  );
}

/** US-3.10: phụ đề ở NGOÀI player; bấm từ → popover (từ mục tiêu có nghĩa; từ khác chỉ nghe TTS). */
export function InteractiveSubtitle({ word }: { word: Word }) {
  const clip = word.video_clip!;
  const [vi, setVi] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const target = word.word.toLowerCase().split(" ")[0]!;
  const tokens = clip.subtitle_en.split(/(\s+)/);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);
  const isTarget = (w: string) => { const c = w.toLowerCase().replace(/[^a-z'-]/g, ""); return c.length >= 3 && (c.startsWith(target.slice(0, Math.max(3, target.length - 2)))); };
  return (
    <div className="card inset flex flex-col gap-2" onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
      <p className="text-lg leading-relaxed" lang="en">
        {tokens.map((tk, i) => tk.trim() === "" ? tk : (
          <span key={i} style={{ position: "relative" }}>
            <button className="underline decoration-dotted" style={{ background: isTarget(tk) ? "var(--butter)" : "transparent", color: isTarget(tk) ? "var(--butter-ink)" : "inherit", borderRadius: 6, padding: "0 2px", minHeight: 28 }} onClick={() => { setOpen(open === `${i}` ? null : `${i}`); if (!isTarget(tk)) speakText(tk.replace(/[^\w'-]/g, "")); }} aria-expanded={open === `${i}`}>{tk}</button>
            {open === `${i}` && isTarget(tk) && (
              <span role="dialog" aria-label={word.word} className="card pop" style={{ position: "absolute", zIndex: 5, left: 0, top: "100%", minWidth: 180, background: "var(--card-2)", color: "var(--ink)", boxShadow: "var(--float)" }}>
                <b>{word.word}</b> {word.phonetic && <span className="muted">{word.phonetic}</span>}<br />{word.meaning_vi}<br />
                <button className="underline text-sm" onClick={() => playWord(word)}>🔊 {t("card.listen")}</button>
              </span>
            )}
          </span>
        ))}
      </p>
      {clip.subtitle_vi && (
        <>
          <button className="underline text-sm muted self-start" onClick={() => setVi(!vi)} aria-pressed={vi}>{vi ? t("video.hide_vi") : t("video.show_vi")}</button>
          {vi && <p className="muted" lang="vi">{clip.subtitle_vi}</p>}
        </>
      )}
    </div>
  );
}

/** US-3.13: thẻ từ nổi + ví dụ (có lọc WORK/LIFE nếu dữ liệu có tag). */
export function FloatingWordCard({ word, sfx = true }: { word: Word; sfx?: boolean }) {
  const tags = new Set(word.examples.map((e) => e.tag).filter(Boolean));
  const [tag, setTag] = useState<string | null>(null);
  const list = word.examples.filter((e) => !tag || e.tag === tag);
  return (
    <div className="flex flex-col gap-3">
      <button className="word-chip" onClick={() => playWord(word, sfx)} aria-label={t("card.listen_word", { word: word.word })}>
        <span className="flex items-center justify-between gap-2"><span className="text-2xl font-black">{word.word} <span className="muted text-sm font-normal">({word.pos})</span></span><Art emoji="🔊" size={28} /></span>
        {word.phonetic && <span className="block muted text-sm">{word.phonetic}</span>}
      </button>
      {tags.size > 0 && (
        <div className="flex gap-2" role="group" aria-label={t("card.filter")}>
          {tags.has("WORK") && <GameButton size="sm" variant={tag === "WORK" ? "purple" : "alt"} onClick={() => setTag(tag === "WORK" ? null : "WORK")} aria-pressed={tag === "WORK"}><Art emoji="💼" size={20} />{t("card.work")}</GameButton>}
          {tags.has("LIFE") && <GameButton size="sm" variant={tag === "LIFE" ? "purple" : "alt"} onClick={() => setTag(tag === "LIFE" ? null : "LIFE")} aria-pressed={tag === "LIFE"}><Art emoji="🏠" size={20} />{t("card.life")}</GameButton>}
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {list.map((e) => (
          <li key={e.id}><button className="example" onClick={() => speakText(e.en)}><span className="block font-bold text-lg leading-snug" lang="en">“{e.en}”</span><span className="block muted mt-1" lang="vi">{e.vi}</span></button></li>
        ))}
      </ul>
    </div>
  );
}

export const rateLabel = () => `${getRate()}×`;
export { nextRate };

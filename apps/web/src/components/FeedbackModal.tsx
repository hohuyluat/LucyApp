"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { GameButton } from "./ui/GameButton";
import { Modal } from "./ui/Modal";

/** US-9.4: hỏi 1–5 sao + ý kiến sau bài thứ 3 và thứ 10; đóng = bỏ qua, không hỏi lại mốc đó. */
export function FeedbackModal({ milestone, lessonId, onClose }: { milestone: 3 | 10; lessonId?: string; onClose: () => void }) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() { setBusy(true); try { await api("/api/feedback", "POST", { score, comment: comment || undefined, lesson_id: lessonId, milestone }); } finally { setBusy(false); onClose(); } }
  async function skip() { try { await api("/api/feedback", "POST", { dismiss: true, milestone }); } finally { onClose(); } }
  return (
    <Modal title={t("feedback.title")} onClose={skip}>
      <h2 className="text-lg font-extrabold">{t("feedback.title")}</h2>
      <div className="flex gap-1 my-3 justify-center" role="radiogroup" aria-label={t("feedback.stars")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={score === n} aria-label={t("feedback.n_stars", { n })} className="text-4xl" style={{ minWidth: 44, minHeight: 44, filter: n <= score ? "none" : "grayscale(1) opacity(.5)" }} onClick={() => setScore(n)}>⭐</button>
        ))}
      </div>
      <textarea className="input" rows={3} maxLength={500} placeholder={t("feedback.placeholder")} value={comment} onChange={(e) => setComment(e.target.value)} aria-label={t("feedback.placeholder")} />
      <GameButton block className="mt-3" disabled={score === 0} loading={busy} onClick={send}>{t("feedback.send")}</GameButton>
    </Modal>
  );
}

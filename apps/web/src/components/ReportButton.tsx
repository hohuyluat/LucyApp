"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { GameButton } from "./ui/GameButton";
import { Modal } from "./ui/Modal";
import { Art } from "./ui/Art";

const KINDS = ["WRONG_MEANING", "WRONG_AUDIO", "BAD_VIDEO", "TYPO", "OTHER"] as const;

/** US-8.6: báo lỗi nội dung (≤ 10/ngày; ghi chú ≤ 200 ký tự, hiển thị dạng văn bản thuần). */
export function ReportButton({ wordId }: { wordId: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]>("WRONG_MEANING");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true); setMsg("");
    try { await api("/api/reports", "POST", { word_id: wordId, kind, note: note || undefined }); setMsg(t("report.thanks")); setTimeout(() => setOpen(false), 900); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : t("common.error")); }
    finally { setBusy(false); }
  }
  return (
    <>
      <GameButton variant="alt" size="sm" onClick={() => setOpen(true)} aria-label={t("report.open")}><Art emoji="🚩" size={22} /></GameButton>
      {open && (
        <Modal title={t("report.title")} onClose={() => setOpen(false)}>
          <h2 className="text-lg font-extrabold mb-2">{t("report.title")}</h2>
          <label className="flex flex-col gap-1 text-sm mb-2">{t("report.kind")}
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{KINDS.map((k) => <option key={k} value={k}>{t(`report.kinds.${k}`)}</option>)}</select>
          </label>
          <label className="flex flex-col gap-1 text-sm mb-2">{t("report.note")}
            <textarea className="input" maxLength={200} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {msg && <p role="status" className="text-sm mb-2">{msg}</p>}
          <GameButton block loading={busy} onClick={send}>{t("report.send")}</GameButton>
        </Modal>
      )}
    </>
  );
}

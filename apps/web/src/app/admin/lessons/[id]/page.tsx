"use client";
import { use, useCallback, useEffect, useState } from "react";
import type { Lesson } from "@lucy/schemas";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { GameButton } from "@/components/ui/GameButton";
import { ChallengeFrame, InteractiveSubtitle, MediaCard } from "@/components/lesson/MediaCard";

interface Issue { level: "ERROR" | "WARN"; rule: string; message: string; word_id?: string }
interface Detail { lesson: Lesson & { curation?: { status?: string } }; qa: { status: string; issues: Issue[] }; reports: { word_id: string; kind: string; note: string }[] }
const CHECK = ["meaning", "pos", "examples", "cloze", "image", "audio", "license"] as const;

export default function LessonDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [d, setD] = useState<Detail | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => api<Detail>(`/api/admin/lessons/${id}`).then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : t("common.network_error"))), [id]);
  useEffect(() => { void load(); }, [load]);
  const act = async (body: object, ok: string) => { setMsg(""); setErr(""); try { await api(`/api/admin/lessons/${id}/action`, "POST", body); setMsg(ok); await load(); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } };
  if (!d) return <p role={err ? "alert" : "status"}>{err || t("common.loading")}</p>;
  const l = d.lesson;
  const state = l.is_published ? "PUBLISHED" : l.curation?.status === "REVIEWED" ? "REVIEWED" : "DRAFT";
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-extrabold">{l.lesson_id} · {l.title_vi} <span className="pill">{t(`admin.state.${state}`)}</span> <span className="pill">QA {d.qa.status}</span></h1>
      {msg && <p role="status" style={{ color: "var(--brand)" }}>{msg}</p>}{err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}

      <section className="card flex flex-col gap-2"><h2 className="font-bold">{t("admin.lessons.qa_issues")}</h2>
        {d.qa.issues.length === 0 ? <p className="muted text-sm">{t("admin.lessons.no_issues")}</p> : <ul className="text-sm">{d.qa.issues.map((i, k) => <li key={k} style={{ color: i.level === "ERROR" ? "var(--bad)" : "var(--warn)" }}>[{i.level}] {i.rule}{i.word_id ? ` (${i.word_id})` : ""}: {i.message}</li>)}</ul>}
      </section>

      <section className="card flex flex-col gap-2"><h2 className="font-bold">{t("admin.lessons.review")}</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1">{CHECK.map((c) => <label key={c} className="flex gap-2 items-center min-h-[44px]"><input type="checkbox" className="w-5 h-5" checked={!!checks[c]} onChange={(e) => setChecks({ ...checks, [c]: e.target.checked })} />{t(`admin.check.${c}`)}</label>)}</div>
        <GameButton size="sm" variant="alt" onClick={() => act({ do: "review", checklist: checks }, t("admin.lessons.reviewed"))}>{t("admin.lessons.mark_reviewed")}</GameButton>
        <label className="text-sm flex flex-col gap-1">{t("admin.lessons.reason")}<input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("admin.lessons.reason_ph")} /></label>
        <div className="flex gap-2">
          <GameButton size="sm" disabled={l.is_published} onClick={() => act({ do: "publish", reason: reason || undefined }, t("admin.lessons.published"))}>{t("admin.lessons.publish")}</GameButton>
          <GameButton size="sm" variant="bad" disabled={!l.is_published} onClick={() => act({ do: "unpublish" }, t("admin.lessons.unpublished"))}>{t("admin.lessons.unpublish")}</GameButton>
        </div>
      </section>

      <section className="flex flex-col gap-2"><h2 className="font-bold">{t("admin.lessons.words")} ({l.words.length})</h2>
        {l.words.map((w) => (
          <div key={w.word_id} className="card flex flex-col gap-2">
            <button className="flex justify-between text-left" onClick={() => setOpen(open === w.word_id ? null : w.word_id)} aria-expanded={open === w.word_id}><b>{w.word_id} · {w.word} <span className="muted">({w.pos})</span></b><span className="muted">{w.meaning_vi}</span></button>
            {open === w.word_id && <WordEditor lessonId={id} w={w} onSaved={load} />}
          </div>
        ))}
      </section>
      {d.reports.length > 0 && <section className="card"><h2 className="font-bold">{t("admin.lessons.open_reports")}</h2><ul className="text-sm">{d.reports.map((r, i) => <li key={i}>{r.word_id} · {r.kind}: {r.note}</li>)}</ul></section>}
    </div>
  );
}

function WordEditor({ lessonId, w, onSaved }: { lessonId: string; w: Lesson["words"][number]; onSaved: () => void }) {
  const [f, setF] = useState({ meaning_vi: w.meaning_vi, phonetic: w.phonetic ?? "", ex: w.examples.map((e) => ({ id: e.id, en: e.en, vi: e.vi })) });
  const [clip, setClip] = useState({ youtube_id: w.video_clip?.youtube_id ?? "", start_sec: w.video_clip?.start_sec ?? 0, end_sec: w.video_clip?.end_sec ?? 7, subtitle_en: w.video_clip?.subtitle_en ?? "", subtitle_vi: w.video_clip?.subtitle_vi ?? "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [prev, setPrev] = useState(false);
  const patch = async (body: object) => { setMsg(""); setErr(""); try { const r = await api<{ warnings?: string[] }>(`/api/admin/lessons/${lessonId}/words/${w.word_id}`, "PATCH", body); setMsg(t("admin.saved") + (r.warnings?.length ? ` · ${r.warnings.join(" ")}` : "")); onSaved(); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-4 items-center flex-wrap"><MediaCard word={w} size="sm" />{w.audio.tts === "FILE" ? <span className="pill">audio: file</span> : <span className="pill">audio: TTS</span>}</div>
      <label className="text-sm flex flex-col gap-1">{t("admin.word.meaning")}<input className="input" value={f.meaning_vi} onChange={(e) => setF({ ...f, meaning_vi: e.target.value })} /></label>
      <label className="text-sm flex flex-col gap-1">{t("admin.word.phonetic")}<input className="input" value={f.phonetic} onChange={(e) => setF({ ...f, phonetic: e.target.value })} /></label>
      {f.ex.map((e, i) => (
        <div key={e.id} className="grid md:grid-cols-2 gap-2">
          <label className="text-sm flex flex-col gap-1">EN {e.id}<input className="input" value={e.en} onChange={(x) => setF({ ...f, ex: f.ex.map((y, j) => (j === i ? { ...y, en: x.target.value } : y)) })} /></label>
          <label className="text-sm flex flex-col gap-1">VI<input className="input" value={e.vi} onChange={(x) => setF({ ...f, ex: f.ex.map((y, j) => (j === i ? { ...y, vi: x.target.value } : y)) })} /></label>
        </div>
      ))}
      <GameButton size="sm" onClick={() => patch({ meaning_vi: f.meaning_vi, phonetic: f.phonetic || null, examples: f.ex })}>{t("common.save")}</GameButton>

      <fieldset className="card inset flex flex-col gap-2"><legend className="font-bold px-1">{t("admin.clip.title")}</legend>
        <p className="text-xs muted">{t("admin.clip.hint")}</p>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-sm flex flex-col gap-1 col-span-3 md:col-span-1">YouTube ID<input className="input" value={clip.youtube_id} maxLength={11} onChange={(e) => setClip({ ...clip, youtube_id: e.target.value })} /></label>
          <label className="text-sm flex flex-col gap-1">{t("admin.clip.start")}<input className="input" type="number" step="0.5" min={0} value={clip.start_sec} onChange={(e) => setClip({ ...clip, start_sec: Number(e.target.value) })} /></label>
          <label className="text-sm flex flex-col gap-1">{t("admin.clip.end")}<input className="input" type="number" step="0.5" min={0} value={clip.end_sec} onChange={(e) => setClip({ ...clip, end_sec: Number(e.target.value) })} /></label>
        </div>
        <p className="text-xs" style={{ color: clip.end_sec - clip.start_sec >= 5 && clip.end_sec - clip.start_sec <= 10 ? "var(--brand)" : "var(--bad)" }}>{t("admin.clip.len", { n: (clip.end_sec - clip.start_sec).toFixed(1) })}</p>
        <label className="text-sm flex flex-col gap-1">{t("admin.clip.sub_en")}<textarea className="input" rows={2} value={clip.subtitle_en} onChange={(e) => setClip({ ...clip, subtitle_en: e.target.value })} /></label>
        <label className="text-sm flex flex-col gap-1">{t("admin.clip.sub_vi")}<textarea className="input" rows={2} value={clip.subtitle_vi} onChange={(e) => setClip({ ...clip, subtitle_vi: e.target.value })} /></label>
        <div className="flex gap-2 flex-wrap">
          <GameButton size="sm" variant="alt" disabled={!/^[\w-]{11}$/.test(clip.youtube_id)} onClick={() => setPrev(!prev)}>{prev ? t("admin.clip.hide_preview") : t("admin.clip.preview")}</GameButton>
          <GameButton size="sm" onClick={() => patch({ clip: { ...clip, subtitle_vi: clip.subtitle_vi || null } })}>{t("admin.clip.save")}</GameButton>
          {w.video_clip && <GameButton size="sm" variant="bad" onClick={() => patch({ clip: null })}>{t("admin.clip.remove")}</GameButton>}
        </div>
        {prev && /^[\w-]{11}$/.test(clip.youtube_id) && <><ChallengeFrame word={{ ...w, video_clip: { youtube_id: clip.youtube_id, start_sec: clip.start_sec, end_sec: clip.end_sec, subtitle_en: clip.subtitle_en, subtitle_vi: clip.subtitle_vi || null, source: null, health: { status: "UNCHECKED" } } }} onFallback={() => setErr(t("admin.clip.fallback"))} /><InteractiveSubtitle word={{ ...w, video_clip: { youtube_id: clip.youtube_id, start_sec: clip.start_sec, end_sec: clip.end_sec, subtitle_en: clip.subtitle_en || "…", subtitle_vi: clip.subtitle_vi || null, source: null, health: { status: "UNCHECKED" } } }} /></>}
      </fieldset>
      {msg && <p role="status" style={{ color: "var(--brand)" }}>{msg}</p>}{err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
    </div>
  );
}

"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { NPCS } from "@lucy/game-engine";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { speak } from "@/lib/speech";
import { useDoing } from "@/lib/use-doing";
import { useLife } from "@/lib/use-life";
import { markView3DFailed } from "@/lib/view3d";
import { gapBefore, ZONE_TABS, type Credit, type TopicArticle, type TopicWord, type ZoneSpace, type ZoneTab } from "@/lib/zone-space";
import { Lesson, type StartData } from "@/components/lesson/Lesson";
import { Acts, Mission, Things } from "@/components/life/Bits";
import { Quiz } from "@/components/life/Quiz";
import { Talk } from "@/components/life/Talk";
import { WordPop } from "@/components/life/WordPop";
import { useSession } from "@/components/SessionProvider";
import { useStage } from "@/components/three/Backdrop";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { Art } from "@/components/ui/Art";
import { GameButton } from "@/components/ui/GameButton";
import { Icon } from "@/components/ui/Icon";
import { ICON } from "@/components/zone-icons";

const ZoneRoom = dynamic(() => import("@/components/three/ZoneRoom"), { ssr: false });
const TAB_ART: Record<ZoneTab, string> = { explore: "🔎", talk: "🗣️", quiz: "📝", photos: "🖼️", news: "📰", words: "💬", grammar: "📘" };

function By({ c }: { c: Credit | null }) {
  if (!c) return null;
  return <span className="credit">{c.url ? <a href={c.url} target="_blank" rel="noreferrer">{c.by}</a> : c.by} · {c.license_url ? <a href={c.license_url} target="_blank" rel="noreferrer">{c.license}</a> : c.license}</span>;
}

/** Tô các từ của chủ đề trong bài đọc; bấm vào để xem nghĩa. Câu chữ giữ nguyên như nguồn. */
function Reading({ a, words, onWord, read, onRead }: { a: TopicArticle; words: TopicWord[]; onWord: (w: TopicWord) => void; /** đã đọc xong; null = không theo dõi */ read: boolean | null; onRead: () => void }) {
  const [vi, setVi] = useState(false);
  const find = useMemo(() => {
    const by = new Map(words.map((w) => [w.word.toLowerCase(), w])), esc = [...by.keys()].sort((x, y) => y.length - x.length).map((k) => k.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&"));
    return { by, re: esc.length ? new RegExp(`\\b(${esc.join("|")})(s|es)?\\b`, "gi") : null };
  }, [words]);
  const mark = (s: string) => {
    if (!find.re) return s;
    const out: React.ReactNode[] = []; let at = 0;
    for (const m of s.matchAll(find.re)) { const w = find.by.get(m[1]!.toLowerCase())!; out.push(s.slice(at, m.index), <button key={m.index} type="button" className="mark-word" onClick={() => onWord(w)}>{m[0]}</button>); at = m.index + m[0].length; }
    out.push(s.slice(at)); return out;
  };
  return (
    <article className="topic-article" aria-label={a.title}>
      <div className="flex items-start justify-between gap-2"><h3 lang="en">{a.title}</h3><button type="button" className="icon-btn" aria-label={t("zone.listen_article", { name: a.title })} onClick={() => speak(a.text.join(" "))}><Icon name="speaker" size={22} /></button></div>
      {a.vi && <button type="button" className="btn3d sm alt self-start" aria-pressed={vi} onClick={() => setVi(!vi)}>{t(vi ? "life.hide_vi" : "life.show_vi")}</button>}
      {a.text.map((p, i) => <Fragment key={p.slice(0, 40)}><p lang="en">{mark(p)}</p>{vi && a.vi?.text[i] && <p className="article-vi">{a.vi.text[i]}</p>}</Fragment>)}
      {vi && a.vi && <span className="credit">{t("zone.translated_by", { name: a.vi.by })}</span>}
      <By c={a.credit} />
      {read !== null && <GameButton size="sm" variant={read ? "alt" : "primary"} disabled={read} aria-label={`${t(read ? "zone.read_done" : "zone.read_mark")}: ${a.title}`} onClick={onRead}>{t(read ? "zone.read_done" : "zone.read_mark")}</GameButton>}
    </article>
  );
}

function WordTile({ w, onHear }: { w: TopicWord; onHear?: () => void }) {
  return (
    <li className="topic-word">
      {w.photo ? <img src={w.photo.src} alt="" width={w.photo.w} height={w.photo.h} loading="lazy" /> : w.emoji && <span className="topic-emoji"><Art emoji={w.emoji} size={64} /></span>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1"><b lang="en" className="text-lg">{w.word}</b><button type="button" className="icon-btn" aria-label={t("zone.listen", { w: w.word })} onClick={() => { speak(w.word); onHear?.(); }}><Icon name="speaker" size={20} /></button></div>
        <div className="text-sm muted">{w.phonetic && <span lang="en">{w.phonetic} · </span>}{t(`zone.pos.${w.pos}`)}{w.from === "LESSON" && <> · <span className="in-lesson">{t("zone.in_lesson")}</span></>}</div>
        <div className="font-bold">{w.meaning_vi}</div>
        {w.example && <p className="text-sm mt-1"><span lang="en">{w.example.en}</span>{w.example.vi && <span className="block muted">{w.example.vi}</span>}</p>}
        <By c={w.credit} />{w.photo && <span className="credit"> {t("zone.photo_by")} <By c={w.photo.credit} /></span>}
      </div>
    </li>
  );
}

/** Không gian chủ đề của một vùng: phòng 3D đúng chủ đề + tranh ảnh, bài báo, từ vựng, ngữ pháp của chủ đề đó, rồi vào bài học. */
export default function ZonePage() {
  const { id } = useParams<{ id: string }>(), { me, refresh, setImmersive } = useSession(), stage = useStage();
  const [data, setData] = useState<ZoneSpace | null>(null), [err, setErr] = useState(""), [tab, setTab] = useState<ZoneTab | null>(null), [word, setWord] = useState<TopicWord | null>(null);
  const [lesson, setLesson] = useState<StartData | null>(null), [busy, setBusy] = useState(false);
  const life = useLife(), d = useDoing(life, id, () => void refresh()), [who, setWho] = useState<"npc" | "you" | null>(null), [readSet, setRead] = useState<ReadonlySet<string>>(new Set());
  const tabs = useMemo(() => (life.on ? ZONE_TABS : ZONE_TABS.filter((k) => k !== "explore" && k !== "talk" && k !== "quiz")), [life.on]);
  const load = useCallback(async () => { try { setData(await api<ZoneSpace>(`/api/zones/${encodeURIComponent(id)}`)); setErr(""); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } }, [id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setImmersive(!!lesson); return () => setImmersive(false); }, [lesson, setImmersive]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const clear = d.clear;
  const pick = useCallback((k: ZoneTab) => { setTab(k); setWord(null); clear(); }, [clear]);
  const hear = (w: string) => life.touch(id, w);
  const finishReading = async (title: string) => { try { await life.read(id, title); setRead((s) => new Set(s).add(title)); setErr(""); } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } };
  async function play() {
    setErr(""); setBusy(true);
    try { setLesson(await api<StartData>("/api/lessons/start", "POST", { zone: id })); }
    catch (e) { setErr(e instanceof ApiError ? (e.code === "NO_LESSON" ? t("home.no_lesson") : e.message) : t("common.network_error")); }
    finally { setBusy(false); }
  }
  if (lesson) return <Lesson data={lesson} me={me} onMe={refresh} onExit={() => { setLesson(null); void refresh(); void load(); }} />;
  if (!data) return <main id="main" className="page p-6 text-center">{err ? <p role="alert">{err} <Link href="/" className="underline">{t("zone.back")}</Link></p> : <p role="status">{t("common.loading")}</p>}</main>;
  const { zone } = data, now = tab ?? tabs[0]!, host = NPCS.find((n) => n.work === id), room = life.state?.rooms.find((r) => r.zone === id), count: Record<ZoneTab, number> = { explore: 1, talk: host ? 1 : 0, quiz: data.articles.length, photos: data.photos.length, news: data.articles.length, words: data.words.length, grammar: data.grammar.length };
  const onKey = (e: React.KeyboardEvent) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); const k = tabs[(tabs.indexOf(now) + d + tabs.length) % tabs.length]!; pick(k); document.getElementById(`tab-${k}`)?.focus(); };
  return (
    <>
      {stage && <SceneBoundary fallback={null} onFail={markView3DFailed}><ZoneRoom data={data} tab={tab} items={me.equipped} onPick={pick} word={d.focus} onWord={(w) => { setTab("explore"); d.pick(w); }} speaking={who} pose={d.pose} live={life.on} /></SceneBoundary>}
      <main id="main" className={`page zone-page flex flex-col gap-3 ${stage ? "on-stage" : "max-w-4xl lg:p-8"}`} style={{ ["--zc" as string]: `var(--zone-${zone.zone_id.toLowerCase()}, var(--violet))` }}>
        <header className="flex items-center gap-3">
          <Link href="/" className="icon-btn" aria-label={t("zone.back")}><Icon name="right" size={22} className="rotate-180" /></Link>
          <h1 className="page-title flex-1 min-w-0"><Art emoji={ICON[zone.zone_id] ?? "🗺️"} size={40} />{zone.name_vi}</h1>
          {zone.lesson_count > 0 && zone.unlocked && <GameButton variant="warn" loading={busy} onClick={play}><Icon name="play" size={20} fill stroke={1} />{t("zone.study")}</GameButton>}
        </header>
        {zone.lesson_count === 0 ? <p className="text-sm muted">{t("zone.no_lesson")}</p> : !zone.unlocked && <p className="text-sm muted">{t("zone.locked", { lv: zone.min_level, now: me.level.level })}</p>}
        {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
        {room && <Mission life={life} room={room} />}
        <div className={`zone-tabs ${tabs.length === 4 ? "four" : ""}`} role="tablist" aria-label={t("zone.tabs")} onKeyDown={onKey}>
          {tabs.map((k) => <button key={k} id={`tab-${k}`} role="tab" type="button" aria-selected={now === k} aria-controls="zone-tab" tabIndex={now === k ? 0 : -1} onClick={() => pick(k)}><Art emoji={TAB_ART[k]} size={26} />{t(`zone.tab.${k}`)}</button>)}
        </div>
        <section id="zone-tab" role="tabpanel" aria-labelledby={`tab-${now}`} tabIndex={0} className="flex flex-col gap-3">
          {now === "explore" && <>
            {d.pop ? <WordPop w={d.pop.w} title={d.pop.title} onClose={d.closePop} /> : <p className="text-sm muted">{t("life.things_hint")}</p>}
            {d.note && <p role="alert" style={{ color: "var(--bad)" }}>{d.note}</p>}
            <Things life={life} place={id} on={d.focus} onPick={d.pick} />
            <Acts life={life} place={id} busy={d.busy} onAct={(a) => void d.doAct(a)} />
          </>}
          {now === "talk" && host && <Talk npc={host.id} place={id} onSpeaker={setWho} />}
          {now === "quiz" && count.quiz > 0 && <Quiz place={id} />}
          {count[now] === 0 && <p className="card text-center">{t("zone.empty")}</p>}
          {now === "photos" && <ul className="topic-photos">{data.photos.map((p) => <li key={p.src}><figure><img src={p.src} alt={p.title} width={p.w} height={p.h} loading="lazy" /><figcaption><span lang="en">{p.title}</span><By c={p.credit} /></figcaption></figure></li>)}</ul>}
          {now === "news" && data.articles.length > 0 && <><p className="text-sm muted">{t("zone.news_hint")}</p>{word && <div className="word-pop" role="status"><ul><WordTile w={word} onHear={() => hear(word.word)} /></ul><button type="button" className="icon-btn" aria-label={t("common.close")} onClick={() => setWord(null)}><Icon name="x" size={20} /></button></div>}{data.articles.map((a) => <Reading key={a.title} a={a} words={data.words} onWord={(w) => { setWord(w); hear(w.word); }} read={life.on ? readSet.has(a.title) : null} onRead={() => void finishReading(a.title)} />)}</>}
          {now === "words" && <ul className="topic-words">{data.words.map((w) => <WordTile key={w.word} w={w} onHear={() => hear(w.word)} />)}</ul>}
          {now === "grammar" && data.grammar.map((g) => (
            <article key={g.rule} className="topic-rule">
              <h3>{t(`zone.rule.${g.rule}`)}</h3><p className="text-sm">{g.uses[0]!.note}</p>
              <ul>{g.uses.map((u) => <li key={u.before + u.target}><span lang="en">{u.before} <mark>{u.target}</mark>{gapBefore(u.after)}{u.after}</span>{u.vi && <span className="block text-sm muted">{u.vi}</span>}</li>)}</ul>
            </article>
          ))}
        </section>
      </main>
    </>
  );
}

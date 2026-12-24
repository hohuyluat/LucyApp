"use client";
import { useEffect, useMemo, useState } from "react";
import type { Question } from "@lucy/game-engine";
import { t } from "@/i18n";
import { speakText } from "@/lib/audio";
import { GameButton } from "@/components/ui/GameButton";
import { Art } from "@/components/ui/Art";
import { Icon } from "@/components/ui/Icon";

export interface GameProps { q: Question; locked: boolean; picked: string | null; onAnswer: (v: string) => void; showText: boolean; captions?: Record<string, string> }
const state = (q: Question, o: string, picked: string | null) => (picked === null ? "" : o === q.answer ? "good" : o === picked ? "bad" : "alt");
const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Lựa chọn trắc nghiệm: có số 1–4 (phím tắt do khung chơi xử lý), đúng/sai đổi màu rõ. */
function Options({ q, picked, locked, onAnswer }: GameProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label={t("game.options")}>
      {q.options.map((o, i) => (
        <button key={o} data-b3={i} className={`btn3d opt ${state(q, o, picked)} ${picked === o && o !== q.answer ? "shake" : ""}`} disabled={locked} onClick={() => onAnswer(o)}>
          <span className="opt-key" aria-hidden>{i + 1}</span>
          <span className="min-w-0 break-words">{o}</span>
        </button>
      ))}
    </div>
  );
}

function SpeakBtn({ text, big = false, autoplay = false }: { text: string; big?: boolean; autoplay?: boolean }) {
  useEffect(() => { if (autoplay) speakText(text); }, [autoplay, text]);
  return (
    <GameButton variant="purple" size={big ? "lg" : "sm"} className={big ? "speak-big" : ""} onClick={() => speakText(text)} aria-label={t("game.listen_again")}>
      <Icon name="speaker" size={big ? 40 : 22} stroke={2.5} />
    </GameButton>
  );
}

/** Chọn nghĩa của từ tiếng Anh. */
export function MeaningGame(p: GameProps) {
  return (
    <>
      <p className="quiz-ask">{t("game.meaning_q")}</p>
      <div className="quiz-word" lang="en"><span>{p.q.prompt.word}</span><SpeakBtn text={p.q.prompt.word ?? ""} /></div>
      <Options {...p} />
    </>
  );
}

/** Cho nghĩa tiếng Việt → chọn từ tiếng Anh. */
export function ReverseGame(p: GameProps) {
  return (
    <>
      <p className="quiz-ask">{t("game.reverse_q")}</p>
      <div className="quiz-word" lang="vi"><span>{p.q.prompt.meaning}</span></div>
      <Options {...p} />
    </>
  );
}

/** Nghe từ → chọn cách viết. Thiết bị không có giọng đọc → hiện nghĩa tiếng Việt thay cho âm thanh để bài vẫn làm được. */
export function ListenGame(p: GameProps) {
  const [speak] = useState(canSpeak);
  return (
    <>
      <p className="quiz-ask">{speak ? t("game.listen_q") : t("game.listen_no_tts")}</p>
      <div className="flex justify-center">{speak ? <SpeakBtn text={p.q.prompt.word ?? ""} big autoplay /> : <div className="quiz-word" lang="vi"><span>{p.q.prompt.meaning}</span></div>}</div>
      <Options {...p} />
    </>
  );
}

/** Xếp chữ cái thành từ: chạm chữ để đặt, chạm ô đã đặt để bỏ. */
export function SpellGame(p: GameProps) {
  const { q, locked, onAnswer } = p;
  const letters = q.prompt.letters ?? [];
  const [chosen, setChosen] = useState<number[]>([]);
  const left = letters.map((_, i) => i).filter((i) => !chosen.includes(i));
  const word = chosen.map((i) => letters[i]).join("");
  return (
    <>
      <p className="quiz-ask">{t("game.spell_q")}</p>
      <div className="quiz-word" lang="vi"><span>{q.prompt.meaning}</span><SpeakBtn text={q.prompt.word ?? ""} /></div>
      <div className="flex flex-wrap gap-2 justify-center min-h-[58px]" aria-live="polite">
        {Array.from({ length: letters.length }, (_, k) => {
          const i = chosen[k];
          return i === undefined
            ? <span key={k} role="img" className="tile-slot" aria-label={t("game.spell_slot", { n: k + 1 })} />
            : <button key={k} data-b3="1" className="tile on" disabled={locked} onClick={() => setChosen(chosen.filter((_, j) => j !== k))} aria-label={t("game.remove_block", { w: letters[i]! })}>{letters[i]}</button>;
        })}
      </div>
      <div className="flex flex-wrap gap-2 justify-center">
        {left.map((i) => <button key={i} data-b3={i} className="tile" disabled={locked} onClick={() => setChosen([...chosen, i])}>{letters[i]}</button>)}
      </div>
      <div className="flex gap-2">
        <GameButton variant="alt" disabled={locked || chosen.length === 0} onClick={() => setChosen([])}><Icon name="reset" size={18} />{t("game.spell_clear")}</GameButton>
        <GameButton variant="warn" className="flex-1" disabled={locked || chosen.length !== letters.length} onClick={() => onAnswer(word)}>{t("game.check")}</GameButton>
      </div>
    </>
  );
}

/** Điền từ: câu có chỗ trống phát sáng + bản dịch tiếng Việt làm gợi ý (tránh nhiều đáp án cùng hợp lý). */
export function ClozeGame(p: GameProps) {
  const parts = (p.q.prompt.sentence ?? "").split("_____");
  return (
    <>
      <p className="quiz-ask">{t("game.cloze_q")}</p>
      <div className="quiz-sentence" lang="en">
        {parts[0]}<span className={`cloze-blank ${p.picked ? (p.picked === p.q.answer ? "ok" : "no") : ""}`}>{p.picked ?? "\u00a0"}</span>{parts[1]}
      </div>
      {p.q.prompt.sentence_vi && <p className="text-center muted" lang="vi">{p.q.prompt.sentence_vi}</p>}
      <Options {...p} />
    </>
  );
}

/** Phản xạ 5 giây. Đồng hồ dừng khi tab ẩn; tắt hoàn toàn khi `unlimited`. Không phát được audio → tự hiện chữ. */
export function ReplyGame(p: GameProps & { unlimited: boolean; onTimeout: () => void; onTick?: (left: number) => void }) {
  const { q, unlimited, onTimeout, onTick, picked } = p;
  const TOTAL = 5000;
  const [left, setLeft] = useState(TOTAL);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    if (unlimited || picked !== null) return;
    let last = performance.now(), l = TOTAL, raf = 0;
    const loop = (now: number) => {
      if (!document.hidden) l -= now - last;
      last = now;
      setLeft(Math.max(0, l)); onTick?.(Math.max(0, l));
      if (l <= 0) { onTimeout(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [unlimited, picked, onTimeout, onTick]);
  useEffect(() => { setOk(speakText(q.prompt.question ?? "")); }, [q.qid, q.prompt.question]);
  const text = p.showText || !ok;
  return (
    <>
      <div className="text-center flex flex-col gap-2 items-center">
        <GameButton variant="warn" onClick={() => setOk(speakText(q.prompt.question ?? ""))}><Icon name="speaker" size={22} />{t("game.listen_again")}</GameButton>
        {text && <div className="quiz-sentence" lang="en">{q.prompt.question}</div>}
      </div>
      {!unlimited && (
        <div className="bar" role="timer" aria-label={t("game.timer")} aria-live="off"><i style={{ width: `${(left / TOTAL) * 100}%`, background: left < 2000 ? "var(--bad)" : "var(--warn)", transition: "none" }} /></div>
      )}
      <Options {...p} />
    </>
  );
}

/** Nghe & chọn hình. Mỗi hình kèm nghĩa tiếng Việt: riêng hình không đủ để nhận ra từ trừu tượng. */
export function AudioPickGame(p: GameProps) {
  const { q, picked, locked, onAnswer, captions } = p;
  return (
    <>
      <p className="quiz-ask">{t("game.listen_pick")}</p>
      <div className="flex justify-center"><SpeakBtn text={q.prompt.word ?? ""} big autoplay /></div>
      <div className="grid grid-cols-2 gap-3" role="group" aria-label={t("game.options")}>
        {q.options.map((o, i) => (
          <button key={o} data-b3={i} className={`btn3d opt pick-card ${state(q, o, picked)} ${picked === o && o !== q.answer ? "shake" : ""}`} disabled={locked} onClick={() => onAnswer(o)} aria-label={captions?.[o] ? undefined : q.option_labels?.[o]}>
            <Art emoji={q.option_labels?.[o] ?? ""} size={96} />
            {captions?.[o] && <span lang="vi">{captions[o]}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

/** Ghép câu: xem nghĩa tiếng Việt rồi chạm các khối theo thứ tự; có hoàn tác. */
export function BlocksGame(p: GameProps) {
  const { q, locked, onAnswer } = p;
  const tokens = q.prompt.tokens ?? [];
  const [chosen, setChosen] = useState<number[]>([]);
  const left = useMemo(() => tokens.map((_, i) => i).filter((i) => !chosen.includes(i)), [tokens, chosen]);
  const sentence = chosen.map((i) => tokens[i]).join(" ");
  return (
    <>
      <p className="quiz-ask">{t("game.blocks_q")}</p>
      {q.prompt.sentence_vi && <div className="quiz-word" lang="vi"><span>{q.prompt.sentence_vi}</span></div>}
      <p className="text-center text-sm muted">{t("game.blocks_hint")}</p>
      <div className="answer-line" aria-live="polite">
        {chosen.map((i, k) => <button key={`${i}-${k}`} data-b3="1" className="tile wide on" disabled={locked} onClick={() => setChosen(chosen.filter((_, j) => j !== k))} aria-label={t("game.remove_block", { w: tokens[i]! })}>{tokens[i]}</button>)}
      </div>
      <div className="flex flex-wrap gap-2 justify-center">
        {left.map((i) => <button key={i} data-b3={i} className="tile wide" disabled={locked} onClick={() => setChosen([...chosen, i])}>{tokens[i]}</button>)}
      </div>
      <div className="flex gap-2">
        <GameButton variant="alt" disabled={locked || chosen.length === 0} onClick={() => setChosen(chosen.slice(0, -1))}><Icon name="undo" size={18} />{t("game.undo")}</GameButton>
        <GameButton variant="warn" className="flex-1" disabled={locked || chosen.length !== tokens.length} onClick={() => onAnswer(sentence)}>{t("game.check")}</GameButton>
      </div>
    </>
  );
}

/** Nối cặp (kiểu Quizlet Match): chọn một từ bên trái rồi nghĩa bên phải. Sai 3 lần → tính là chưa đúng. Đáp án gửi lên là chuỗi chuẩn của engine. */
export function MatchGame(p: GameProps) {
  const { q, locked, onAnswer } = p;
  const left = q.prompt.left ?? [], right = q.prompt.right ?? [];
  const truth = useMemo(() => new Map(q.answer.split("|").map((x) => { const k = x.indexOf("="); return [x.slice(0, k), x.slice(k + 1)] as const; })), [q.answer]);
  const [sel, setSel] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const MAX = 3;
  function pick(side: "l" | "r", v: string) {
    if (locked) return;
    if (side === "l") { setSel(v === sel ? null : v); return; }
    if (!sel) return;
    if (truth.get(sel) === v) {
      const nd = [...done, sel];
      setDone(nd); setSel(null);
      if (nd.length === left.length) onAnswer(q.answer);
    } else {
      const m = misses + 1;
      setMisses(m); setFlash(v); setTimeout(() => setFlash(null), 350);
      if (m >= MAX) onAnswer("MISS");
    }
  }
  const matchedVi = new Set(done.map((d) => truth.get(d)));
  return (
    <>
      <p className="quiz-ask">{t("game.match_q")}</p>
      <div className="flex justify-between text-sm muted"><span>{t("game.match_done", { n: done.length, total: left.length })}</span><span>{t("game.match_misses", { n: misses })}</span></div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2" role="group" aria-label={t("game.match_left")}>
          {left.map((w) => <button key={w} data-b3="0" lang="en" className={`btn3d opt match ${done.includes(w) ? "good" : ""} ${sel === w ? "sel" : ""}`} disabled={locked || done.includes(w)} onClick={() => pick("l", w)} aria-pressed={sel === w}>{w}</button>)}
        </div>
        <div className="flex flex-col gap-2" role="group" aria-label={t("game.match_right")}>
          {right.map((v) => <button key={v} data-b3="1" lang="vi" className={`btn3d opt match ${matchedVi.has(v) ? "good" : ""} ${flash === v ? "bad shake" : ""}`} disabled={locked || matchedVi.has(v)} onClick={() => pick("r", v)}>{v}</button>)}
        </div>
      </div>
    </>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { playScript, stopScript } from "@/lib/exam-audio";
import { enoughTalk, speakSteps, type Scored, type SpeakStep } from "@/lib/exam-score";
import type { TaskView } from "@/lib/exam-types";
import { Recorder, type Clip, type MicState } from "@/lib/recorder";
import { GameButton } from "@/components/ui/GameButton";
import { Rubric, Samples, TaskPrompt, Total } from "./Score";
import { Player, Timer, useCountdown } from "./bits";

type Stage = "ready" | "prep" | "talk" | "review";
/** Phần Nói: chuẩn bị → nói (ghi âm trong máy) → nghe lại, so với mẫu, tự chấm theo tiêu chí. Không có micro vẫn luyện được. */
export function Speaking({ tasks, onAgain, onHub }: { tasks: readonly TaskView[]; onAgain: () => void; onHub: () => void }) {
  const steps = useMemo(() => speakSteps(tasks), [tasks]);
  const [mic, setMic] = useState<MicState | null>(null), [asking, setAsking] = useState(false), [at, setAt] = useState(0), [stage, setStage] = useState<Stage>("ready");
  const [clip, setClip] = useState<Clip | null>(null), [passed, setPassed] = useState<Record<string, boolean>>({}), [done, setDone] = useState<Scored[]>([]);
  const rec = useRef<Recorder | null>(null);
  useEffect(() => { const r = new Recorder(); rec.current = r; return () => { r.close(); stopScript(); }; }, []);
  const step = steps[at];

  async function open() { setAsking(true); setMic(await rec.current!.open()); setAsking(false); }
  function talk() { stopScript(); rec.current?.start(); setStage("talk"); }
  async function stop(s: SpeakStep) {
    const c = (await rec.current?.stop()) ?? null;
    setClip(c); setPassed(c ? { talk: enoughTalk(s.task.kind, c.spoken, s.talk) } : {}); setStage("review");
  }
  function next(s: SpeakStep) {
    stopScript();
    setDone((d) => [...d, { kind: s.task.kind, passed }]); setClip(null); setPassed({}); setAt(at + 1); setStage("ready"); window.scrollTo({ top: 0 });
  }

  if (mic === null) return (
    <section className="card flex flex-col gap-3">
      <h2 className="text-xl font-extrabold">{t("exam.mic_title")}</h2>
      <p>{t("exam.mic_body")}</p>
      <div className="flex flex-wrap gap-3"><GameButton loading={asking} onClick={() => void open()}>{t("exam.mic_on")}</GameButton><GameButton variant="alt" onClick={() => setMic("unsupported")}>{t("exam.mic_skip")}</GameButton></div>
    </section>
  );
  if (!step) return <Total title={t("exam.done_title", { s: t("exam.sec.SPEAKING") })} items={done} onAgain={onAgain} onHub={onHub} />;
  const x: Scored = { kind: step.task.kind, passed }, spoken = step.ask?.q ?? (step.task.kind === "ANSWER" ? step.task.prompt : null);
  return (
    <>
      {mic !== "ok" && <p role="note" className="card inset text-sm" style={{ color: "var(--warn)" }}>{t(`exam.mic.${mic}`)}</p>}
      <section className="card flex flex-col gap-4" aria-labelledby="speak-h">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 id="speak-h" className="font-extrabold text-lg">{t("exam.task_title", { n: at + 1, total: steps.length, k: t(`exam.kind.${step.task.kind}`) })}</h2>
          {stage === "prep" && <Phase key={`p${at}`} sec={step.prep} label={t("exam.prep_left")} onEnd={talk} />}
          {stage === "talk" && <Phase key={`t${at}`} sec={step.talk} label={t("exam.talk_left")} onEnd={() => void stop(step)} />}
        </div>
        <p className="muted text-sm">{t(`exam.do.${step.task.kind}`, { prep: step.prep, talk: step.talk })}</p>
        {stage !== "ready" && <TaskPrompt task={step.task} ask={step.ask?.q} />}
        {stage === "ready" && <GameButton size="lg" onClick={() => { setStage("prep"); if (spoken) playScript([{ s: "W", t: spoken }]); }}>{t("exam.see_task")}</GameButton>}
        {stage === "prep" && <GameButton variant="warn" onClick={talk}>{t("exam.talk_now")}</GameButton>}
        {stage === "talk" && <><p role="status" className="font-extrabold" style={{ color: "var(--warn)" }}>{mic === "ok" ? t("exam.recording") : t("exam.talking")}</p><GameButton variant="bad" onClick={() => void stop(step)}>{t("exam.talk_done")}</GameButton></>}
        {stage === "review" && (
          <>
            {clip && <div><p className="font-bold mb-1">{t("exam.your_clip", { n: Math.round(clip.spoken) })}</p>{/* eslint-disable-next-line jsx-a11y/media-has-caption */}<audio controls src={clip.url} className="w-full" /></div>}
            {step.task.kind === "READ_ALOUD" && <div><p className="font-bold mb-1">{t("exam.model_voice")}</p><Player lines={[{ s: "W", t: step.task.prompt }]} size="sm" /></div>}
            {step.ask && <div><p className="font-bold mb-1">{t("exam.model_voice")}</p><Player lines={[{ s: "M", t: step.ask.a }]} size="sm" /></div>}
            <Samples task={step.task} answer={step.ask?.a} />
            <Rubric x={x} auto={!!clip} onChange={setPassed} />
            <GameButton onClick={() => next(step)}>{at < steps.length - 1 ? t("exam.next") : t("exam.see_total")}</GameButton>
          </>
        )}
      </section>
    </>
  );
}
function Phase({ sec, label, onEnd }: { sec: number; label: string; onEnd: () => void }) {
  return <Timer left={useCountdown(sec, onEnd)} warnAt={5} label={label} />;
}

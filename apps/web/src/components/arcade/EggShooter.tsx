"use client";
import { useEffect, useRef, useState } from "react";
import { speedBonusOf } from "@lucy/game-engine";
import { t } from "@/i18n";
import { haptic, playSfx } from "@/lib/sfx";
import { Art } from "@/components/ui/Art";
import { Mascot } from "@/components/ui/Mascot";
import { Burst, Pop } from "./fx";
import type { StageProps } from "./types";

const SHELLS = ["#ff8fb8", "#7fd0ff", "#ffd45c", "#a6e86a"];
const BABIES = ["🐲", "🐢", "🐱", "🐦", "🐟"];
const FOES = ["👻", "🦇", "👹", "👺", "🐙"];
const FREEZE_MS = 4500;
const MAX_AIM = 84;
const DROP_MS = 650; // thời gian trứng rơi vào sân đầu mỗi câu; bắn trong lúc này sẽ chờ trứng yên chỗ

/**
 * Bắn trứng: nghĩa tiếng Việt hiện trên bảng gỗ, các quả trứng ghi từ tiếng Anh hạ dần xuống vạch đỏ.
 * Chạm/bấm thẳng vào quả trứng muốn bắn (hoặc ngắm tay bằng chuột / ← → + Space). Trúng trứng ĐÚNG nở thú con, trúng trứng SAI nở quái.
 * Bắn trượt làm ổ sụp nhanh hơn. Câu ngữ pháp là ổ trứng vàng (điểm ×2).
 */
export function EggShooter({ round, index, total, picked, step, state, hopeArmed, onPick, unlimited, reduced, sfx, equipped }: StageProps) {
  const boss = round.kind === "GRAMMAR";
  const finale = boss && index === total - 1;
  const field = useRef<HTMLDivElement>(null);
  const nest = useRef<HTMLDivElement>(null);
  const eggs = useRef<(HTMLDivElement | null)[]>([]);
  const hero = useRef<HTMLDivElement>(null);
  const shot = useRef<HTMLSpanElement>(null);
  const progress = useRef(0);
  const frozenFor = useRef(0);
  const aimRef = useRef(0);
  const firing = useRef(false);
  const readyAt = useRef(0);
  const hz = useRef(150);
  const [aim, setAim] = useState(0);
  const [frozen, setFrozen] = useState(false);
  const [freezes, setFreezes] = useState(1);
  const [halves, setHalves] = useState(1);
  const [hidden, setHidden] = useState<string[]>([]);
  const [speedTier, setSpeedTier] = useState(50);
  const [miss, setMiss] = useState(0);
  const [recoil, setRecoil] = useState(false);
  const done = picked !== null;
  const hit = picked === round.answer;
  const hitIdx = picked ? round.options.indexOf(picked) : -1;
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  aimRef.current = aim;
  const power = state.combo >= 6 ? "rainbow" : state.combo >= 3 ? "fire" : "";

  useEffect(() => { if (state.combo > 0 && state.combo % 3 === 0) { setFreezes((c) => Math.min(3, c + 1)); setHalves((c) => Math.min(3, c + 1)); } }, [state.combo]);
  useEffect(() => { if (boss) playSfx("boss", sfx); }, [round.rid, boss, sfx]);

  const place = () => {
    const box = field.current, el = nest.current;
    if (!box || !el) return;
    const p = progress.current;
    const travel = Math.max(0, box.clientHeight - hz.current - (el.offsetTop + el.offsetHeight) - 4);
    const sway = reduced ? 0 : Math.sin(p * Math.PI * 4 + index) * 8;
    el.style.transform = `translate(${sway}px, ${p * travel}px)`;
    box.style.setProperty("--p", unlimited ? "0" : String(p));
    box.classList.toggle("danger", p > 0.75 && !unlimited);
  };

  useEffect(() => {
    const box = field.current;
    if (box) hz.current = parseFloat(getComputedStyle(box).getPropertyValue("--hz")) || 150;
    progress.current = 0; frozenFor.current = 0; firing.current = false;
    readyAt.current = performance.now() + DROP_MS;
    setFrozen(false); setHidden([]); setSpeedTier(50); setMiss(0);
    place();
  }, [round.rid]);

  useEffect(() => {
    if (done || unlimited) return;
    const duration = boss ? 22_000 : Math.max(8_000, 14_000 - index * 600);
    let last = performance.now(), raf = 0, elapsed = 0;
    const loop = (now: number) => {
      const dt = document.hidden ? 0 : Math.min(100, now - last);
      last = now;
      // trứng chỉ bắt đầu hạ sau khi đã rơi yên vào sân
      if (now >= readyAt.current) {
        elapsed += dt;
        if (frozenFor.current > 0) { frozenFor.current -= dt; if (frozenFor.current <= 0) setFrozen(false); }
        else progress.current = Math.min(1, progress.current + dt / duration);
        setSpeedTier(speedBonusOf(elapsed));
      }
      place();
      if (progress.current >= 1) { pickRef.current(""); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [round.rid, done, unlimited, boss, index]);

  /** Bắn theo góc `deg` (0 = thẳng lên). Có `target` → trúng đúng quả đó; không thì lấy quả đầu tiên nằm trên tia đạn, không có → trượt. */
  function fire(deg: number, target = -1) {
    const box = field.current?.getBoundingClientRect(), from = hero.current?.getBoundingClientRect(), s = shot.current;
    if (done || firing.current || !box || !from || !s) return;
    firing.current = true;
    const ox = from.left + from.width / 2, oy = from.top + from.height * 0.2;
    const rad = (deg * Math.PI) / 180, dx = Math.sin(rad), dy = -Math.cos(rad);
    let best = -1, bestAlong = Infinity;
    eggs.current.forEach((el, i) => {
      if (!el || hidden.includes(round.options[i]!) || (target >= 0 && i !== target)) return;
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = Math.min(r.width, r.height) * (target >= 0 ? 0.6 : 0.42);
      const vx = cx - ox, vy = cy - oy, along = vx * dx + vy * dy, perp = Math.abs(vx * dy - vy * dx);
      if (along > 0 && perp <= R && along < bestAlong) { best = i; bestAlong = along; }
    });
    const len = best >= 0 ? bestAlong : box.height * 1.1;
    const x0 = ox - box.left, y0 = oy - box.top, x1 = x0 + dx * len, y1 = y0 + dy * len;
    playSfx("whoosh", sfx);
    haptic(10, !reduced);
    setRecoil(true); setTimeout(() => setRecoil(false), 260);
    s.style.opacity = "1";
    const anim = s.animate([{ transform: `translate(${x0}px, ${y0}px) scale(.6)` }, { transform: `translate(${x1}px, ${y1}px) scale(1.15)` }], { duration: reduced ? 1 : 300, easing: "cubic-bezier(.3,0,.7,1)", fill: "forwards" });
    anim.onfinish = () => {
      s.style.opacity = "0";
      if (best >= 0) { firing.current = false; playSfx("crack", sfx); pickRef.current(round.options[best]!); return; }
      playSfx("miss", sfx);
      setMiss((m) => m + 1);
      progress.current = Math.min(0.98, progress.current + 0.07);
      firing.current = false;
    };
  }

  const aimAt = (clientX: number, clientY: number) => {
    const from = hero.current?.getBoundingClientRect();
    if (!from) return 0;
    const dx = clientX - (from.left + from.width / 2), dy = clientY - (from.top + from.height * 0.2);
    const a = Math.max(-MAX_AIM, Math.min(MAX_AIM, (Math.atan2(dx, Math.max(8, -dy)) * 180) / Math.PI));
    setAim(a);
    return a;
  };
  /** Nhắm thẳng vào quả trứng `i` rồi bắn (chờ trứng rơi yên nếu mới vào sân). */
  const shootEgg = (i: number) => {
    if (done) return;
    const go = () => {
      const el = eggs.current[i];
      if (!el || firing.current) return;
      const r = el.getBoundingClientRect();
      fire(aimAt(r.left + r.width / 2, r.top + r.height / 2), i);
    };
    const wait = readyAt.current - performance.now();
    if (wait > 0) setTimeout(go, wait); else go();
  };
  const tapAt = (x: number, y: number) => {
    const i = eggs.current.findIndex((el) => { if (!el) return false; const r = el.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    if (i >= 0 && !hidden.includes(round.options[i]!)) shootEgg(i);
    else if (performance.now() >= readyAt.current) fire(aimAt(x, y));
  };

  function freeze() {
    if (freezes <= 0 || done || unlimited || frozen) return;
    setFreezes((c) => c - 1); frozenFor.current = FREEZE_MS; setFrozen(true); playSfx("freeze", sfx);
  }
  function half() {
    if (halves <= 0 || done || hidden.length) return;
    setHalves((c) => c - 1);
    setHidden(round.options.filter((o) => o !== round.answer).slice(0, Math.max(1, round.options.length - 2)));
    playSfx("star", sfx);
  }
  const keys = useRef({ freeze, half, fire, shootEgg });
  keys.current = { freeze, half, fire, shootEgg };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "q") return keys.current.freeze();
      if (k === "w") return keys.current.half();
      if (e.key === "ArrowLeft" || k === "a") { e.preventDefault(); setAim((a) => Math.max(-MAX_AIM, a - 8)); return; }
      if (e.key === "ArrowRight" || k === "d") { e.preventDefault(); setAim((a) => Math.min(MAX_AIM, a + 8)); return; }
      if (e.key === " ") { if ((e.target as HTMLElement).closest("button")) return; e.preventDefault(); keys.current.fire(aimRef.current); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= round.options.length && !done && !hidden.includes(round.options[n - 1]!)) keys.current.shootEgg(n - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [round, done, hidden]);

  const hatched = (i: number) => done && (round.options[i] === round.answer || i === hitIdx);
  const cheer = done && hit ? (step?.speed_bonus === 50 ? t("arcade.perfect") : step?.speed_bonus ? t("arcade.great") : t("arcade.nice")) : "";
  return (
    <div className="egs">
      <div
        ref={field}
        onPointerMove={(e) => { if (!done && e.pointerType === "mouse") aimAt(e.clientX, e.clientY); }}
        onPointerDown={(e) => { if (!done) tapAt(e.clientX, e.clientY); }}
        className={`eg-field ${(done && !hit) || miss % 2 === 1 ? "shake" : ""} ${done && hit ? "flash" : ""} ${frozen ? "frozen" : ""} ${boss ? "bossfight" : ""}`}
      >
        <span className="eg-sun" aria-hidden /><span className="eg-cloud c1" aria-hidden /><span className="eg-cloud c2" aria-hidden />
        <span className="eg-hills" aria-hidden /><span className="eg-ground" aria-hidden /><span className="eg-line" aria-hidden />
        {!unlimited && <span className="arena-timer" aria-hidden title={t("arcade.time_bar")}><i /></span>}
        {!unlimited && !done && speedTier > 0 && <span className="arena-speed" aria-hidden style={{ top: "1rem" }}>⚡ +{speedTier}</span>}
        <div className={`eg-sign ${done ? (hit ? "good" : "bad") : ""}`} key={`sign-${round.rid}`}>
          {boss && <span className="monster-boss">{t(finale ? "arcade.final_boss" : "arcade.boss_nest")}</span>}
          <span lang={boss ? "en" : "vi"}>{round.prompt}</span>
          {done && <span className="ans" lang="en">{hit ? `✓ ${round.answer}` : t("arcade.right_answer", { w: round.answer })}{!hit && <span className="tap" lang="vi">{t("arcade.skip")} ›</span>}</span>}
        </div>
        {boss && <div className="eg-guard" aria-hidden><div className={done && hit ? "" : "bob"}><Art emoji={finale ? "🐉" : "🐲"} size={finale ? 120 : 92} /></div></div>}
        <div ref={nest} key={`nest-${round.rid}`} className="eg-nest">
          {round.options.map((o, i) => {
            const out = hidden.includes(o);
            const ok = done && o === round.answer, bad = done && i === hitIdx && !hit;
            const shell = boss ? "#ffd24a" : SHELLS[i % SHELLS.length]!;
            return (
              <div key={o} className={`egg-slot enter ${boss ? "gold" : ""}`} style={{ ["--i" as string]: i }}>
                <span className="egg-straw" aria-hidden />
                <div
                  ref={(el) => { eggs.current[i] = el; }}
                  aria-hidden
                  className={`egg ${hatched(i) ? "cracked" : ""} ${ok ? "good" : ""} ${bad ? "bad" : ""} ${out ? "gone" : ""}`}
                  style={{ ["--shell" as string]: shell, ["--i" as string]: i, ["--fs" as string]: `${Math.max(0.72, Math.min(1.15, 6.4 / o.length))}rem` }}
                >
                  {hatched(i) ? <span className="egg-baby"><Art emoji={ok ? BABIES[index % BABIES.length]! : FOES[index % FOES.length]!} size={72} /></span> : <i className="egg-spots" />}
                  <b lang="en" className="egg-word">{o}</b>
                </div>
                {ok && hit && <Burst colors={[shell, "#fff", "#ffd35c"]} n={12} spread={110} reduced={reduced} />}
                {bad && <Burst colors={[shell, "#6b2540", "#222"]} n={8} spread={80} reduced={reduced} size={10} />}
                {ok && hit && <b className="fx-pop gold" aria-hidden>+{step?.gained}{step?.hope_placed ? " ×2" : ""}</b>}
              </div>
            );
          })}
        </div>
        <span ref={shot} className={`eg-shot ${power}`} aria-hidden />
        {!done && <span className="eg-aim" aria-hidden style={{ transform: `translateX(-50%) rotate(${aim}deg)` }} />}
        <div ref={hero} className={`eg-hero ${hopeArmed ? "hope-glow" : ""} ${recoil ? "recoil" : ""}`}>
          <div style={{ transform: `rotate(${aim / 5}deg)` }}><Mascot mood={done ? (hit ? "cheer" : "sad") : hopeArmed ? "happy" : "idle"} size={104} items={equipped} /></div>
        </div>
        {cheer && <span className="eg-cheer" key={`c${round.rid}`}><Pop tone={step?.speed_bonus ? "cyan" : "good"}>{cheer}</Pop></span>}
        {miss > 0 && !done && <span className="eg-cheer" key={`m${miss}`}><Pop tone="bad">{t("arcade.miss_shot")}</Pop></span>}
        {step?.shield_earned && <p className="mh-banner"><Art emoji="🛡️" size={36} />{t("arcade.shield_earned")}</p>}
        {step?.hope && <p className="mh-banner hope"><Art emoji="⭐" size={36} />{t("arcade.hope_healed")}</p>}
      </div>
      <div className="mh-controls">
        <div className="mh-spells" role="group" aria-label={t("arcade.spells")}>
          {round.options.map((o, i) => (
            <button key={o} className={`spell-btn s${i} ${done ? (o === round.answer ? "good" : o === picked ? "bad" : "off") : hidden.includes(o) ? "gone" : ""}`} disabled={done || hidden.includes(o)} onClick={() => shootEgg(i)}>
              <kbd aria-hidden>{i + 1}</kbd><span lang="en">{o}</span>
            </button>
          ))}
        </div>
        <div className="mh-powers">
          {!unlimited && <button className="power-btn" disabled={freezes === 0 || done || frozen} onClick={freeze}><Art emoji="❄️" size={24} />{t("arcade.freeze", { n: freezes })}</button>}
          <button className="power-btn" disabled={halves === 0 || done || hidden.length > 0} onClick={half}><Art emoji="✨" size={24} />{t("arcade.fifty", { n: halves })}</button>
        </div>
        <p className="text-xs muted text-center hint-long">{t("arcade.egg_hint")}</p>
      </div>
    </div>
  );
}

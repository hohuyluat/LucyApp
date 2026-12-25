"use client";
import { useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { haptic, playSfx } from "@/lib/sfx";
import { Art } from "@/components/ui/Art";
import { Mascot } from "@/components/ui/Mascot";
import { StageControls, StageOverlay } from "./StageHud";
import { Burst } from "./fx";
import type { StageProps } from "./types";
import { useEggs } from "./useEggs";

const SHELLS = ["#ff8fb8", "#7fd0ff", "#ffd45c", "#a6e86a"];
const BABIES = ["🐲", "🐢", "🐱", "🐦", "🐟"];
const FOES = ["👻", "🦇", "👹", "👺", "🐙"];
const MAX_AIM = 84;

/**
 * Bắn trứng: nghĩa tiếng Việt hiện trên bảng gỗ, các quả trứng ghi từ tiếng Anh hạ dần xuống vạch đỏ.
 * Chạm/bấm thẳng vào quả trứng muốn bắn (hoặc ngắm tay bằng chuột / ← → + Space). Trúng trứng ĐÚNG nở thú con, trúng trứng SAI nở quái.
 * Bắn trượt làm ổ sụp nhanh hơn. Câu ngữ pháp là ổ trứng vàng (điểm ×2).
 */
export function EggShooter(p: StageProps) {
  const { round, index, picked, step, state, hopeArmed, unlimited, reduced, sfx, equipped } = p;
  const field = useRef<HTMLDivElement>(null);
  const nest = useRef<HTMLDivElement>(null);
  const eggs = useRef<(HTMLDivElement | null)[]>([]);
  const hero = useRef<HTMLDivElement>(null);
  const shot = useRef<HTMLSpanElement>(null);
  const aimRef = useRef(0);
  const hz = useRef(150);
  const [aim, setAim] = useState(0);
  const [recoil, setRecoil] = useState(false);
  aimRef.current = aim;
  const power = state.combo >= 6 ? "rainbow" : state.combo >= 3 ? "fire" : "";

  const place = () => {
    const box = field.current, el = nest.current;
    if (!box || !el) return;
    const k = progress.current;
    const travel = Math.max(0, box.clientHeight - hz.current - (el.offsetTop + el.offsetHeight) - 4);
    const sway = reduced ? 0 : Math.sin(k * Math.PI * 4 + index) * 8;
    el.style.transform = `translate(${sway}px, ${k * travel}px)`;
    box.style.setProperty("--p", unlimited ? "0" : String(k));
    box.classList.toggle("danger", k > 0.75 && !unlimited);
  };

  const g = useEggs(p, { tick: place, shoot: (i) => shootEgg(i), turn: (d) => setAim((a) => Math.max(-MAX_AIM, Math.min(MAX_AIM, a + d * 8))), fire: () => fire(aimRef.current) });
  const { boss, finale, done, hit, hitIdx, progress, readyAt, firing, frozen, hidden, miss } = g;
  useEffect(() => { const box = field.current; if (box) hz.current = parseFloat(getComputedStyle(box).getPropertyValue("--hz")) || 150; place(); }, [round.rid]);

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
    anim.onfinish = () => { s.style.opacity = "0"; g.land(best); };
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

  const hatched = (i: number) => done && (round.options[i] === round.answer || i === hitIdx);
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
        <StageOverlay p={p} g={g} miss={miss} bossKey="arcade.boss_nest" finaleKey="arcade.final_boss" />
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
                {bad && <Burst colors={[shell, "#c02447", "#ffc2cd"]} n={8} spread={80} reduced={reduced} size={10} />}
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
      </div>
      <StageControls p={p} g={g} choose={shootEgg} label={t("arcade.spells")} hint={t("arcade.egg_hint")} />
    </div>
  );
}

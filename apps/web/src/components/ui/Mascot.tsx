"use client";
import { useId } from "react";
import { t } from "@/i18n";
import { Art } from "./Art";
import type { Avatar } from "@lucy/schemas";
import { useStyle } from "@/lib/use-style";

export type Mood = "idle" | "happy" | "sad" | "cheer" | "sleepy";

/** US-3.3: cô bé Lucy bằng SVG thuần (không tải ảnh ngoài), đổi biểu cảm theo `mood`. Trang trí → ẩn khỏi trình đọc màn hình trừ khi có `label`. */
export interface WornItem { sku: string; emoji: string; slot: string }

/** Phụ kiện vẽ bằng SVG ngay trên hệ tọa độ của Lucy (viewBox 120×120) nên luôn khớp đúng chỗ: sau lưng → thân → mặt → đầu. */
const BACK: Record<string, React.ReactNode> = {
  CAPE_WIZARD: (
    <g>
      <path d="M42 80 10 110q50 10 100 0L78 80z" fill="#4640c4" stroke="#1c1862" strokeWidth="2" strokeLinejoin="round" />
      <path d="M42 80 10 110q11 3 21 4z" fill="#6a63e6" />
      <circle cx="26" cy="104" r="2" fill="#ffe27a" /><circle cx="95" cy="104" r="2.4" fill="#ffe27a" /><circle cx="86" cy="95" r="1.6" fill="#ffe27a" />
    </g>
  ),
};
const BODY: Record<string, React.ReactNode> = {
  SCARF_RED: (
    <g>
      <path d="M69 86 73 106l10-3-4-19z" fill="#c4233c" stroke="#8f1228" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M38 78q22 9 44 0l2 9q-24 10-48 0z" fill="#e0314b" stroke="#8f1228" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M43 84q17 6 34 0" stroke="#ff8aa0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  ),
  SUIT_OFFICE: (
    <g>
      <path d="M43 83q17-6 34 0l5 24q-22 7-44 0z" fill="#33415f" stroke="#141c33" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M50 80 60 97 70 80z" fill="#fff" stroke="#c9d1e6" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M58 85h4l2 12-4 4-4-4z" fill="#d6284b" stroke="#8f1228" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="60" cy="104.5" r="1.2" fill="#ffd95e" />
    </g>
  ),
};
const FACE: Record<string, React.ReactNode> = {
  GLASSES_SUN: (
    <g>
      <path d="M33 50 25 47M87 50l8-3" stroke="#0a0e1e" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="32.5" y="44" width="25.5" height="18" rx="8" fill="#1a2242" stroke="#0a0e1e" strokeWidth="2" />
      <rect x="62" y="44" width="25.5" height="18" rx="8" fill="#1a2242" stroke="#0a0e1e" strokeWidth="2" />
      <path d="M58 50q2-2 4 0" stroke="#0a0e1e" strokeWidth="2.6" fill="none" />
      <path d="M37 49q4-3 8-2M66.5 49q4-3 8-2" stroke="#7f96d9" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </g>
  ),
};
const HEAD: Record<string, React.ReactNode> = {
  HAT_WOOL: (
    <g>
      <path d="M22 35Q22 5 60 5t38 30q-38-11-76 0z" fill="#3aa6e8" stroke="#1d6aa3" strokeWidth="2" strokeLinejoin="round" />
      <path d="M41 11q-6 8-7 16M60 6v20M79 11q6 8 7 16" stroke="#7cc8f5" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M23 26q37-11 74 0a5.5 5.5 0 0 1 2 10q-39-11-78 0a5.5 5.5 0 0 1 2-10z" fill="#f4f7ff" stroke="#b3c0dc" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="60" cy="4" r="6" fill="#f4f7ff" stroke="#b3c0dc" strokeWidth="2" />
    </g>
  ),
  HAT_BOW: (
    <g transform="rotate(16 82 18)">
      <path d="M82 18 62 6q-3 12 0 24zM82 18l20-12q3 12 0 24z" fill="#ff6aa8" stroke="#b02e68" strokeWidth="2" strokeLinejoin="round" />
      <path d="M66 12l8 5M98 12l-8 5" stroke="#ffb3d2" strokeWidth="2" strokeLinecap="round" />
      <circle cx="82" cy="18" r="5.5" fill="#ff93c0" stroke="#b02e68" strokeWidth="2" />
    </g>
  ),
  HAT_PARTY: (
    <g transform="rotate(-9 60 18)">
      <path d="M41 21 60-9l19 30q-19 7-38 0z" fill="#ffc22e" stroke="#b9780a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M46.5 14q13.5 5 27 0M52 5q8 3 16 0" stroke="#ff4d8d" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="60" cy="-8" r="4.5" fill="#ff4d8d" stroke="#b02e68" strokeWidth="1.5" />
      <circle cx="55" cy="20" r="1.7" fill="#42b8ff" /><circle cx="67" cy="20" r="1.7" fill="#2ed99a" />
    </g>
  ),
  HAT_PILOT: (
    <g>
      <path d="M20 40Q18 6 60 6t40 34q-40-15-80 0z" fill="#a37a50" stroke="#4e3720" strokeWidth="2" strokeLinejoin="round" />
      <path d="M20 39q-3 16 3 27 7 1 8-5-2-12 0-25zM100 39q3 16-3 27-7 1-8-5 2-12 0-25z" fill="#8d6a45" stroke="#4e3720" strokeWidth="2" strokeLinejoin="round" />
      <path d="M21 32q39-13 78 0" stroke="#4e3720" strokeWidth="4" fill="none" />
      <rect x="34" y="14" width="23" height="15" rx="7.5" fill="#9fe3ff" stroke="#3b3b46" strokeWidth="2.5" />
      <rect x="63" y="14" width="23" height="15" rx="7.5" fill="#9fe3ff" stroke="#3b3b46" strokeWidth="2.5" />
      <path d="M57 21h6" stroke="#3b3b46" strokeWidth="3" /><path d="M39 19q3-2 7-1M68 19q3-2 7-1" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
  ),
  CROWN_GOLD: (
    <g>
      <path d="M39 19 35-1l13 9L60-5l12 13 13-9-4 20z" fill="#ffc933" stroke="#a86a00" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M38.5 14q21.5-5 43 0l-1 8q-20.5-5-41 0z" fill="#ffd95e" stroke="#a86a00" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="60" cy="14.8" r="2.8" fill="#e0314b" /><circle cx="47.5" cy="15.8" r="1.9" fill="#42b8ff" /><circle cx="72.5" cy="15.8" r="1.9" fill="#2ed99a" />
      <circle cx="35" cy="-1" r="2.5" fill="#fff3b0" /><circle cx="60" cy="-5" r="2.5" fill="#fff3b0" /><circle cx="85" cy="-1" r="2.5" fill="#fff3b0" />
    </g>
  ),
};
const FRAMES: Record<string, { a: string; b: string; glow?: boolean }> = {
  FRAME_LEAF: { a: "#7be86a", b: "#2e9c3a" },
  FRAME_BRONZE: { a: "#e8a870", b: "#a35a22" },
  FRAME_SILVER: { a: "#f1f5fb", b: "#8c98b3" },
  FRAME_GOLD: { a: "#ffe27a", b: "#d18a00" },
  FRAME_GLOW: { a: "#9ff4ff", b: "#7250ff", glow: true },
};

/** Nhún và chớp mắt; tắt khi người dùng xin bớt chuyển động. */
const CSS = "@keyframes lucy-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.08)}}@keyframes lucy-breathe{50%{transform:translateY(1.2px)}}.lucy-eye{transform-box:fill-box;transform-origin:50% 60%;animation:lucy-blink 4.6s infinite}.lucy-head{animation:lucy-breathe 3.2s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.lucy-eye,.lucy-head{animation:none}}";
const HAIR = "#6b3f2a", DARK = "#4c2a1c", LINE = "#3a2350", SKIN = "#ffd9bf";

function Defs({ id, boy }: { id: string; boy: boolean }) {
  return (
    <defs>
      <radialGradient id={`${id}h`} cx="38%" cy="18%" r="95%"><stop offset="0" stopColor="#a3674a" /><stop offset=".45" stopColor={HAIR} /><stop offset="1" stopColor={DARK} /></radialGradient>
      <radialGradient id={`${id}s`} cx="45%" cy="38%" r="75%"><stop offset="0" stopColor="#ffe8d6" /><stop offset=".65" stopColor={SKIN} /><stop offset="1" stopColor="#f6b996" /></radialGradient>
      <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stopColor={boy ? "#143763" : "#3b2168"} /><stop offset=".5" stopColor={boy ? "#23589a" : "#5a3a8c"} /><stop offset="1" stopColor={boy ? "#86c4f7" : "#b99af2"} /></linearGradient>
      <radialGradient id={`${id}w`} cx="38%" cy="15%" r="95%"><stop offset="0" stopColor={boy ? "#ffeaa8" : "#e2d3ff"} /><stop offset=".6" stopColor={boy ? "#ffc845" : "#b99af2"} /><stop offset="1" stopColor={boy ? "#e39a1c" : "#8f6fd6"} /></radialGradient>
    </defs>
  );
}
/** Tóc bob phía sau đầu, đuôi tóc cong vào trong. */
const HairBack = ({ id, boy }: { id: string; boy: boolean }) => <path d={boy ? "M22 50C16 24 36 8 60 8s44 16 38 42c-1 9-5 15-10 17H32c-5-2-9-8-10-17z" : "M17 50C14 22 34 8 60 8s46 14 43 42c1 10 3 18-2 27-4 6-13 7-20 2H39c-7 5-16 4-20-2-5-9-3-17-2-27z"} fill={`url(#${id}h)`} stroke={DARK} strokeWidth="1.5" />;

function Eyes({ id, mood }: { id: string; mood: Mood }) {
  if (mood === "sleepy") return <path d="M38 54q8 6 16 0M66 54q8 6 16 0M39 57l-2 2M81 57l2 2" stroke={LINE} strokeWidth="2.8" fill="none" strokeLinecap="round" />;
  if (mood === "cheer") return <path d="M38 56q8-12 16 0M66 56q8-12 16 0" stroke={LINE} strokeWidth="3.4" fill="none" strokeLinecap="round" />;
  const sad = mood === "sad", y = sad ? 54 : 53;
  return (
    <g className="lucy-eye">
      {[46, 74].map((x, i) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx="7.2" ry={sad ? 8 : 9} fill={`url(#${id}i)`} />
          <path d={i ? `M${x - 8} ${y - 4}q7-9 15-1l2.5-2` : `M${x + 8} ${y - 4}q-7-9-15-1l-2.5-2`} stroke={LINE} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={x - 2.4} cy={y - 3.4} r="2.8" fill="#fff" /><circle cx={x + 2.8} cy={y + 3.6} r="1.5" fill="#fff" />
          {sad && <path d={`M${x - 6} ${y + 6}q6 5 12 0`} stroke="#aee4ff" strokeWidth="2.6" fill="none" strokeLinecap="round" />}
        </g>
      ))}
    </g>
  );
}
/** Mặt, mái và biểu cảm. `clip` = cài nơ hồng (bỏ khi đội mũ). */
function Head({ id, mood, clip, boy }: { id: string; mood: Mood; clip: boolean; boy: boolean }) {
  const sad = mood === "sad", joy = mood === "happy" || mood === "cheer";
  return (
    <>
      <path d="M28 46c0-18 13-28 32-28s32 10 32 28c0 20-13 32-32 32S28 66 28 46z" fill={`url(#${id}s)`} />
      <ellipse cx="37" cy="63.5" rx="6" ry="3.8" fill="#ff8fa3" opacity={joy ? 0.75 : 0.5} /><ellipse cx="83" cy="63.5" rx="6" ry="3.8" fill="#ff8fa3" opacity={joy ? 0.75 : 0.5} />
      <Eyes id={id} mood={mood} />
      <path d="M59 61.500q1 1 2 0" stroke="#e8997a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {mood === "cheer" ? <path d="M52 65q8 2 16 0-1 9-8 9t-8-9z" fill="#c2405c" stroke="#8c2740" strokeWidth="1.6" strokeLinejoin="round" />
        : mood === "happy" ? <path d="M53.5 65.500q6.5 2 13 0-1 6.5-6.5 6.500t-6.5-6.500z" fill="#d9536c" stroke="#8c2740" strokeWidth="1.5" strokeLinejoin="round" />
        : sad ? <path d="M55 71q5-5 10 0" stroke="#a3435a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        : mood === "sleepy" ? <ellipse cx="60" cy="69" rx="2.6" ry="2.2" fill="#c2566c" />
        : <path d="M55.5 67.500q4.5 4 9 0" stroke="#a3435a" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
      {mood === "cheer" && <path d="M56 72q4-2.5 8 0-4 3-8 0z" fill="#ff9fb0" />}
      {boy ? <><path d="M25 53C19 28 34 11 57 11l6-6 3 7c20 2 34 18 29 41-2-7-4-11-7-14-2 2-4 3-7 3l-1-6c-6 6-13 8-21 7l3-5c-10 6-20 7-27 5-5 2-8 5-10 10z" fill={`url(#${id}h)`} />
        <path d="M27 48c-2 7-1 12 2 15l4-15zM93 48c2 7 1 12-2 15l-4-15z" fill={HAIR} /></>
        : <><path d="M26 54C20 30 36 13 60 13s40 17 34 41c-1-8-4-13-8-17-3 4-9 6-15 5 2-2 3-4 3-7-8 7-22 10-34 7-6 2-11 6-14 12z" fill={`url(#${id}h)`} />
        <path d="M26 48c-5 12-4 24 3 30 5-6 4-18 5-31zM94 48c5 12 4 24-3 30-5-6-4-18-5-31z" fill={HAIR} /></>}
      <path d="M36 26q9-9 24-9" stroke="#d49a78" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".75" />
      <path d={sad ? "M40 43l9-3M80 43l-9-3" : joy ? "M40 41q5-4 10-2M80 41q-5-4-10-2" : "M40 42q5-3 10-1M80 42q-5-3-10-1"} stroke={DARK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {sad && <path d="M85 60q5 7 0 9.5-5-2.5 0-9.500z" fill="#8fd8ff" stroke="#4aa8dd" strokeWidth="1" />}
      {clip && (
        <g transform="rotate(18 86 27)">
          <path d="M86 27 75 20.500q-2 6.5 0 13zM86 27l11-6.500q2 6.5 0 13z" fill="#ff7fb0" stroke="#c9427c" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="86" cy="27" r="3.4" fill="#ffb3d2" stroke="#c9427c" strokeWidth="1.5" />
        </g>
      )}
    </>
  );
}
/** Tay theo tâm trạng: [đường tay trái, bàn tay trái, đường tay phải, bàn tay phải]. */
const ARMS: Record<Mood, [string, [number, number], string, [number, number]]> = {
  idle: ["M43 88Q35 94 34 102", [34, 104], "M77 88Q85 94 86 102", [86, 104]],
  happy: ["M43 88Q35 94 34 102", [34, 104], "M77 89Q92 92 100 82", [102, 79]],
  cheer: ["M43 89Q22 90 13 72", [12, 68], "M77 89Q98 90 107 72", [108, 68]],
  sad: ["M43 88Q42 98 52 98", [55, 97], "M77 88Q78 98 68 98", [65, 97]],
  sleepy: ["M43 88Q37 96 38 103", [38.5, 105], "M77 88Q83 96 82 103", [81.5, 105]],
};

export function Mascot({ avatar, mood = "idle", size = 96, label, worn = "", items = [] }: { /** mặc định: nhân vật người chơi đã chọn */ avatar?: Avatar; mood?: Mood; size?: number; label?: string; worn?: string; items?: WornItem[] }) {
  const bySku = (m: Record<string, React.ReactNode>) => items.filter((i) => m[i.sku]).map((i) => <g key={i.sku}>{m[i.sku]}</g>);
  const frame = items.map((i) => ({ i, f: FRAMES[i.sku] })).find((x) => x.f);
  const pet = items.find((i) => i.slot === "PET");
  // món trang phục chưa có hình riêng (thêm từ trang quản trị) → đội lên đỉnh đầu thay vì lơ lửng góc ngoài
  const unknown = items.filter((i) => i.slot === "OUTFIT" && !BACK[i.sku] && !BODY[i.sku] && !FACE[i.sku] && !HEAD[i.sku]);
  const mine = useStyle().avatar, boy = (avatar ?? mine) === "boy";
  const id = useId(), fid = `${id}f`, arm = ARMS[mood], hat = unknown.length > 0 || items.some((i) => HEAD[i.sku]);
  const sleeve = items.some((i) => i.sku === "SUIT_OFFICE") ? "#33415f" : boy ? "#f5b52e" : "#a98ae6";
  return (
    <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={mood === "cheer" ? "bob" : ""} style={{ display: "inline-flex", position: "relative", flex: "none" }}>
      <style href="lucy-mascot" precedence="default">{CSS}</style>
      <svg width={size} height={size} viewBox="0 0 120 120" focusable="false" style={{ overflow: "visible" }}>
        <Defs id={id} boy={boy} />
        {frame?.f && (
          <>
            <defs><linearGradient id={fid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={frame.f.a} /><stop offset="1" stopColor={frame.f.b} /></linearGradient></defs>
            <circle cx="60" cy="60" r="57" fill={frame.f.a} opacity=".16" />
            <circle cx="60" cy="60" r="56.5" fill="none" stroke={`url(#${fid})`} strokeWidth="5" style={frame.f.glow ? { filter: "drop-shadow(0 0 5px #9ff4ff)" } : undefined} />
            <circle cx="60" cy="60" r="56.5" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.2" strokeDasharray="3 7" />
          </>
        )}
        <ellipse cx="60" cy="115" rx="27" ry="3.6" fill="#3a2350" opacity=".22" />
        {bySku(BACK)}
        <g className="lucy-head"><HairBack id={id} boy={boy} /></g>
        <path d="M53 104v8M67 104v8" stroke={SKIN} strokeWidth="7" /><path d="M48 114q0-4 5-4t4 4zM63 114q-1-4 4-4t5 4z" fill={boy ? "#3fa3f0" : "#ff7fb0"} stroke={boy ? "#1f6fb5" : "#c9427c"} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M44 83q16-6 32 0l6 23q-22 7-44 0z" fill={`url(#${id}w)`} stroke={boy ? "#c98a14" : "#7a5cc0"} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M39.5 102q20.5 6 41 0" stroke={boy ? "#fff3cf" : "#e2d3ff"} strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M60 81q-5-4-12-1 0 8 6 10 5-2 6-9zM60 81q5-4 12-1 0 8-6 10-5-2-6-9z" fill="#fff" stroke="#d9cdf2" strokeWidth="1.2" strokeLinejoin="round" />
        {bySku(BODY)}
        <g className="lucy-head">
          <Head id={id} mood={mood} clip={!hat && !boy} boy={boy} />
          {bySku(FACE)}
          {bySku(HEAD)}
          {unknown.slice(0, 1).map((u) => <foreignObject key={u.sku} x="38" y="-14" width="44" height="44"><Art emoji={u.emoji} size={44} /></foreignObject>)}
        </g>
        <path d={`${arm[0]}${arm[2]}`} stroke={sleeve} strokeWidth="9.5" fill="none" strokeLinecap="round" />
        <circle cx={arm[1][0]} cy={arm[1][1]} r="4.8" fill={SKIN} stroke="#eeb08c" strokeWidth="1" /><circle cx={arm[3][0]} cy={arm[3][1]} r="4.8" fill={SKIN} stroke="#eeb08c" strokeWidth="1" />
        {mood === "cheer" && <path d="M9 50 4 43M20 48l-1-8M111 50l5-7M100 48l1-8" stroke="#ffb52e" strokeWidth="3.2" fill="none" strokeLinecap="round" />}
        {mood === "sleepy" && <path d="M97 22h9l-9 10h9M109 6h7l-7 8h7" stroke="#8f6fd6" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      {pet && size >= 72 && (
        <span aria-hidden className="bob" style={{ position: "absolute", right: -size * 0.08, bottom: size * 0.0, display: "flex", filter: "drop-shadow(0 3px 2px #0006)" }}>
          <Art emoji={pet.emoji} size={Math.round(size * 0.36)} />
        </span>
      )}
      {(worn || items.length > 0) && <span className="sr-only">{items.length ? items.map((i) => i.emoji).join("") : worn}</span>}
      {!label && <span className="sr-only">{t("mascot.alt")}</span>}
    </span>
  );
}

/** Logo: khuôn mặt Lucy trong hình tròn hồng kem (bản PNG ở scripts/gen-icons.mjs vẽ cùng nét). */
export function LucyFace({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId(), boy = useStyle().avatar === "boy";
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden focusable="false" style={{ flex: "none" }}>
      <Defs id={id} boy={boy} />
      <defs><radialGradient id={`${id}g`} cx="40%" cy="25%" r="90%"><stop offset="0" stopColor="#fff4ea" /><stop offset="1" stopColor="var(--tint-ffbcd1)" /></radialGradient><clipPath id={`${id}c`}><circle cx="60" cy="60" r="56" /></clipPath></defs>
      <circle cx="60" cy="60" r="57" fill={`url(#${id}g)`} stroke="var(--tint-ff9dbd)" strokeWidth="3" />
      <g clipPath={`url(#${id}c)`}><g transform="translate(60 64) scale(1.04) translate(-60 -47)"><path d="M36 100q0-20 24-20t24 20v8H36z" fill={`url(#${id}w)`} /><HairBack id={id} boy={boy} /><Head id={id} mood="happy" clip={!boy} boy={boy} /></g></g>
    </svg>
  );
}

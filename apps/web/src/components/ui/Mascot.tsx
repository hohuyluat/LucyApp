"use client";
import { useId } from "react";
import { t } from "@/i18n";
import { Art } from "./Art";

export type Mood = "idle" | "happy" | "sad" | "cheer" | "sleepy";

/** US-3.3 MascotOwl: cú Lucy bằng SVG thuần (không tải ảnh ngoài), đổi biểu cảm theo `mood`. Trang trí → ẩn khỏi trình đọc màn hình trừ khi có `label`. */
export interface WornItem { sku: string; emoji: string; slot: string }

/** Phụ kiện vẽ bằng SVG ngay trên hệ tọa độ của cú (viewBox 120×120) nên luôn khớp đúng chỗ: sau lưng → thân → mặt → đầu. */
const BACK: Record<string, React.ReactNode> = {
  CAPE_WIZARD: (
    <g>
      <path d="M26 66 8 110q52 10 104 0L94 66z" fill="#2f2a8f" stroke="#1c1862" strokeWidth="2" strokeLinejoin="round" />
      <path d="M26 66 8 110q10 3 20 4z" fill="#4640c4" />
      <circle cx="30" cy="98" r="2" fill="#ffe27a" /><circle cx="90" cy="102" r="2.4" fill="#ffe27a" /><circle cx="60" cy="108" r="1.8" fill="#ffe27a" />
    </g>
  ),
};
const BODY: Record<string, React.ReactNode> = {
  SCARF_RED: (
    <g>
      <path d="M27 84q33 16 66 0l3 11q-36 17-72 0z" fill="#e0314b" stroke="#8f1228" strokeWidth="2" strokeLinejoin="round" />
      <path d="M78 94 86 118l12-4-6-20z" fill="#c4233c" stroke="#8f1228" strokeWidth="2" strokeLinejoin="round" />
      <path d="M36 91q24 9 48 0" stroke="#ff8aa0" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>
  ),
  SUIT_OFFICE: (
    <g>
      <path d="M32 84 60 98 88 84 94 104q-34 14-68 0z" fill="#27334f" stroke="#141c33" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 83 60 99 72 83z" fill="#fff" stroke="#c9d1e6" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M56 92h8l3 22-7 4-7-4z" fill="#d6284b" stroke="#8f1228" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M57 90h6l1 4h-8z" fill="#b01e3c" />
    </g>
  ),
};
const FACE: Record<string, React.ReactNode> = {
  GLASSES_SUN: (
    <g>
      <rect x="29" y="42" width="30" height="21" rx="9" fill="#10162b" stroke="#0a0e1e" strokeWidth="2" />
      <rect x="61" y="42" width="30" height="21" rx="9" fill="#10162b" stroke="#0a0e1e" strokeWidth="2" />
      <path d="M59 50h2" stroke="#0a0e1e" strokeWidth="3" />
      <path d="M33 47q4-3 9-2M65 47q4-3 9-2" stroke="#6f86c9" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </g>
  ),
};
const HEAD: Record<string, React.ReactNode> = {
  HAT_WOOL: (
    <g>
      <path d="M26 36q2-26 34-26t34 26q-34-9-68 0z" fill="#3aa6e8" stroke="#1d6aa3" strokeWidth="2" strokeLinejoin="round" />
      <rect x="24" y="31" width="72" height="11" rx="5.5" fill="#f4f7ff" stroke="#b3c0dc" strokeWidth="2" />
      <path d="M34 31v11M46 31v11M58 31v11M70 31v11M82 31v11" stroke="#c9d3ea" strokeWidth="1.5" />
      <circle cx="60" cy="9" r="7" fill="#f4f7ff" stroke="#b3c0dc" strokeWidth="2" />
    </g>
  ),
  HAT_BOW: (
    <g transform="rotate(14 86 27)">
      <path d="M86 27 68 15v24zM86 27l18-12v24z" fill="#ff6aa8" stroke="#b02e68" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="86" cy="27" r="6" fill="#ff93c0" stroke="#b02e68" strokeWidth="2" />
    </g>
  ),
  HAT_PARTY: (
    <g transform="rotate(-8 60 20)">
      <path d="M40 38 60 -2l20 40q-20 7-40 0z" fill="#ffc22e" stroke="#b9780a" strokeWidth="2" strokeLinejoin="round" />
      <path d="M46 28q14 5 28 0M50 17q10 4 20 0" stroke="#ff4d8d" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <circle cx="60" cy="-2" r="5" fill="#ff4d8d" stroke="#b02e68" strokeWidth="1.5" />
      <circle cx="56" cy="33" r="2" fill="#42b8ff" /><circle cx="68" cy="34" r="2" fill="#2ed99a" />
    </g>
  ),
  HAT_PILOT: (
    <g>
      <path d="M27 38q1-24 33-24t33 24z" fill="#8d6a45" stroke="#4e3720" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 38h72" stroke="#4e3720" strokeWidth="5" strokeLinecap="round" />
      <rect x="33" y="27" width="21" height="14" rx="7" fill="#9fe3ff" stroke="#333" strokeWidth="2.5" />
      <rect x="66" y="27" width="21" height="14" rx="7" fill="#9fe3ff" stroke="#333" strokeWidth="2.5" />
      <path d="M54 34h12" stroke="#333" strokeWidth="3" />
      <path d="M38 31q3-2 6-1" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  CROWN_GOLD: (
    <g>
      <path d="M32 36 28 8l16 13 16-17 16 17 16-13-4 28z" fill="#ffc933" stroke="#a86a00" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="31" y="31" width="58" height="9" rx="3" fill="#ffd95e" stroke="#a86a00" strokeWidth="2.5" />
      <circle cx="60" cy="35.5" r="3.4" fill="#e0314b" stroke="#8f1228" strokeWidth="1" />
      <circle cx="44" cy="35.5" r="2.4" fill="#42b8ff" /><circle cx="76" cy="35.5" r="2.4" fill="#2ed99a" />
      <circle cx="28" cy="8" r="3" fill="#fff3b0" /><circle cx="60" cy="4" r="3" fill="#fff3b0" /><circle cx="92" cy="8" r="3" fill="#fff3b0" />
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

export function Mascot({ mood = "idle", size = 96, label, worn = "", items = [] }: { mood?: Mood; size?: number; label?: string; worn?: string; items?: WornItem[] }) {
  const bySku = (m: Record<string, React.ReactNode>) => items.filter((i) => m[i.sku]).map((i) => <g key={i.sku}>{m[i.sku]}</g>);
  const frame = items.map((i) => ({ i, f: FRAMES[i.sku] })).find((x) => x.f);
  const pet = items.find((i) => i.slot === "PET");
  // món trang phục chưa có hình riêng (thêm từ trang quản trị) → đội lên đỉnh đầu thay vì lơ lửng góc ngoài
  const unknown = items.filter((i) => i.slot === "OUTFIT" && !BACK[i.sku] && !BODY[i.sku] && !FACE[i.sku] && !HEAD[i.sku]);
  const fid = `${useId()}f`;
  const id = useId();
  const body = `${id}b`, belly = `${id}y`;
  const eye = mood === "sleepy" ? <path d="M38 52q6 5 12 0M70 52q6 5 12 0" stroke="#1e293b" strokeWidth="3" fill="none" strokeLinecap="round" /> : (
    <>
      <circle cx="44" cy="52" r="11" fill="#fff" /><circle cx="76" cy="52" r="11" fill="#fff" />
      <circle cx={mood === "sad" ? 44 : 45} cy={mood === "sad" ? 56 : 53} r="6" fill="#1b1440" /><circle cx={mood === "sad" ? 76 : 77} cy={mood === "sad" ? 56 : 53} r="6" fill="#1b1440" />
      <circle cx={mood === "sad" ? 46 : 47} cy={mood === "sad" ? 54 : 51} r="2" fill="#fff" /><circle cx={mood === "sad" ? 78 : 79} cy={mood === "sad" ? 54 : 51} r="2" fill="#fff" />
    </>
  );
  const mouth = mood === "happy" || mood === "cheer" ? <path d="M52 68q8 11 16 0z" stroke="#c2570c" strokeWidth="3" fill="#ffb52e" strokeLinejoin="round" /> : mood === "sad" ? <path d="M52 76q8-8 16 0" stroke="#7c2d12" strokeWidth="3" fill="none" strokeLinecap="round" /> : <path d="M55 66l5 9 5-9z" fill="#ffb52e" />;
  return (
    <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={mood === "cheer" ? "bob" : ""} style={{ display: "inline-flex", position: "relative", flex: "none" }}>
      <svg width={size} height={size} viewBox="0 0 120 120" focusable="false">
        <defs>
          <radialGradient id={body} cx="35%" cy="25%" r="85%"><stop offset="0" stopColor="#a58bff" /><stop offset=".6" stopColor="#7250ff" /><stop offset="1" stopColor="#42269f" /></radialGradient>
          <radialGradient id={belly} cx="45%" cy="25%" r="85%"><stop offset="0" stopColor="#fff6d8" /><stop offset="1" stopColor="#ffd37a" /></radialGradient>
        </defs>
                {frame?.f && (
          <>
            <defs><linearGradient id={fid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={frame.f.a} /><stop offset="1" stopColor={frame.f.b} /></linearGradient></defs>
            <circle cx="60" cy="62" r="57" fill={frame.f.a} opacity=".14" />
            <circle cx="60" cy="62" r="56" fill="none" stroke={`url(#${fid})`} strokeWidth="5" style={frame.f.glow ? { filter: "drop-shadow(0 0 5px #9ff4ff)" } : undefined} />
            <circle cx="60" cy="62" r="56" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" strokeDasharray="3 7" />
          </>
        )}
        {bySku(BACK)}
        <ellipse cx="60" cy="110" rx="28" ry="5" fill="#050716" opacity=".45" />
        <path d="M30 40 22 12l26 16zM90 40l8-28-26 16z" fill="#5a36e0" />
        <ellipse cx="60" cy="66" rx="40" ry="42" fill={`url(#${body})`} />
        <ellipse cx="60" cy="80" rx="25" ry="26" fill={`url(#${belly})`} />
        {bySku(BODY)}
        {eye}{mouth}
        {bySku(FACE)}
        {bySku(HEAD)}
        {unknown.slice(0, 1).map((u) => <foreignObject key={u.sku} x="38" y="-6" width="44" height="44"><Art emoji={u.emoji} size={44} /></foreignObject>)}
        {mood === "cheer" && <path d="M18 70q-10-14 0-26M102 70q10-14 0-26" stroke="#ffd158" strokeWidth="4" fill="none" strokeLinecap="round" />}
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

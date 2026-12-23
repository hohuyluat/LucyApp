"use client";
import type { CSSProperties } from "react";

/** Hạt vỡ bắn tung từ một điểm (vỏ trứng, tia sáng…). Chỉ CSS animation nên không tốn khung hình; tắt khi `reduced`. */
export function Burst({ colors, n = 10, spread = 90, reduced, size = 12 }: { colors: string[]; n?: number; spread?: number; reduced?: boolean; size?: number }) {
  if (reduced) return null;
  return (
    <span className="fx-burst" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * 360 + (i % 2) * 14;
        const style = { ["--a" as string]: `${a}deg`, ["--d" as string]: `${spread * (0.65 + (i % 3) * 0.25)}px`, ["--s" as string]: `${size * (0.7 + (i % 4) * 0.2)}px`, background: colors[i % colors.length] } as CSSProperties;
        return <i key={i} style={style} />;
      })}
    </span>
  );
}

/** Chữ nổi bay lên (+150, Hoàn hảo!…). */
export function Pop({ children, tone = "gold", className = "" }: { children: React.ReactNode; tone?: "gold" | "good" | "bad" | "cyan"; className?: string }) {
  return <b className={`fx-pop ${tone} ${className}`} aria-hidden>{children}</b>;
}

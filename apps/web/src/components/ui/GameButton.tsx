"use client";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { t } from "@/i18n";

type Variant = "primary" | "alt" | "purple" | "warn" | "pink" | "bad" | "good";
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: "sm" | "md" | "lg"; block?: boolean; loading?: boolean }

/** US-3.2 GameButton3D: nút nhấn 3D, vùng chạm ≥ 44px, trạng thái loading chặn bấm đúp. */
export const GameButton = forwardRef<HTMLButtonElement, Props>(function GameButton({ variant = "primary", size = "md", block, loading, className = "", children, disabled, ...rest }, ref) {
  const v = variant === "primary" ? "" : variant;
  return (
    <button
      type="button"
      {...rest}
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={["btn3d", v, size === "md" ? "" : size, block ? "block" : "", loading ? "is-loading" : "", className].filter(Boolean).join(" ")}
    >
      {loading && <span className="spin" aria-hidden />}
      {loading && <span className="sr-only">{t("common.loading")}</span>}
      {children}
    </button>
  );
});

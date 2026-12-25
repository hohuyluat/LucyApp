"use client";
import { useEffect, useRef } from "react";
import { t } from "@/i18n";

/** Hộp thoại truy cập được: role=dialog, khóa focus, Esc để đóng, trả focus về phần tử trước đó. */
export function Modal({ title, onClose, children, dismissible = true }: { title: string; onClose?: () => void; children: React.ReactNode; dismissible?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const root = ref.current!;
    const focusables = () => Array.from(root.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter((e) => !e.hasAttribute("disabled"));
    (focusables()[0] ?? root).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) onClose?.();
      if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onClose, dismissible]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (dismissible && e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} className="modal pop" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        {children}
        {dismissible && onClose && <button className="underline text-sm font-bold muted mt-3 block mx-auto min-h-[44px] px-4" onClick={onClose}>{t("common.close")}</button>}
      </div>
    </div>
  );
}

export function Confetti() {
  const colors = ["var(--mint)", "var(--butter)", "var(--sky)", "var(--pink)", "var(--violet)"];
  return (
    <div className="confetti" aria-hidden style={{ position: "relative", height: 0 }}>
      {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 6) * 0.08}s` }} />)}
    </div>
  );
}

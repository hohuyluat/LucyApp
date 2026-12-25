/** Dòng báo kết quả trên nền kem: xanh = đã xong (status), hồng = có lỗi (alert). */
export function Note({ bad, className = "", children }: { bad?: boolean; className?: string; children: React.ReactNode }) {
  const tone = bad ? "border-[var(--bad)] bg-[color-mix(in_srgb,var(--bad)_7%,var(--card))] text-[var(--bad-dark)]" : "border-[var(--brand)] bg-[color-mix(in_srgb,var(--mint)_16%,var(--card))] text-[var(--brand-dark)]";
  return <p role={bad ? "alert" : "status"} className={`rounded-[var(--r-md)] border-2 border-dashed px-4 py-2.5 text-sm font-bold ${tone} ${className}`}>{children}</p>;
}

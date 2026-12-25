/** Bộ biểu tượng SVG nội tuyến (nét liền, theo màu chữ): dùng thay cho ký tự emoji/mũi tên trong giao diện để hiển thị giống nhau trên mọi thiết bị. */
const P: Record<string, string> = {
  check: "M5 13l4 4L19 7",
  x: "M6 6l12 12M18 6L6 18",
  speaker: "M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12",
  undo: "M9 7L4 12l5 5M4 12h10a6 6 0 010 12",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  clock: "M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z",
  play: "M8 5v14l11-7z",
  up: "M12 20V5M5 12l7-7 7 7",
  reset: "M4 12a8 8 0 108-8M4 4v5h5",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z",
};
export type IconName = keyof typeof P;
export function Icon({ name, size = 22, stroke = 3, fill = false, className = "" }: { name: IconName; size?: number; stroke?: number; fill?: boolean; className?: string }) {
  return (
    <svg aria-hidden focusable="false" width={size} height={size} viewBox="0 0 24 24" className={className} fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }}>
      <path d={P[name]} />
    </svg>
  );
}

import { ART } from "@/lib/art-map";

/** Hình minh họa: ảnh 3D tự host cho emoji đã có, URL ảnh thật thì dùng thẳng, còn lại hiện emoji. Trang trí → alt rỗng. */
export function Art({ emoji, size = 40, className = "" }: { emoji: string; size?: number; className?: string }) {
  const isUrl = /^(\/|https?:)/.test(emoji);
  const slug = ART[emoji.replace(/️/g, "")];
  if (isUrl || slug) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={isUrl ? emoji : `/art/${slug}.webp`} alt="" width={size} height={size} decoding="async" draggable={false} className={`art ${className}`} style={{ width: size, height: size }} />;
  }
  return <span aria-hidden className={className} style={{ fontSize: size * 0.8, lineHeight: 1 }}>{emoji}</span>;
}

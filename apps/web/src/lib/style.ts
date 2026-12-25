import { AVATARS, THEMES, type Avatar, type Theme } from "@lucy/schemas";

/**
 * Nhân vật chính (nữ: Lucy, nam: Luca) và tông màu chủ đạo người chơi đã chọn (`user.settings`).
 * Không phụ thuộc React hay three (hook ở use-style.ts) để máy chủ, cảnh 3D, chuỗi UI và linh vật 2D cùng đọc được. Vật liệu 3D tạo một lần rồi dùng chung nên đổi lựa chọn thì tải lại trang.
 */
export interface Style { avatar: Avatar; theme: Theme }
export const DEFAULT_STYLE: Style = { avatar: "girl", theme: "sky" };
/** Sắc độ thay cho màu hồng trong cảnh 3D; null = giữ nguyên hồng. */
const HUE: Record<Theme, number | null> = { sky: 208, mint: 160, lavender: 262, sunny: 42, pink: null };
const KEY = "lucy-style", subs = new Set<() => void>();
let now = DEFAULT_STYLE;

export const styleNow = () => now;
export const themeHue = () => HUE[now.theme];
export const heroName = () => (now.avatar === "boy" ? "Luca" : "Lucy");
/** Đổi tên nhân vật trong câu (chuỗi gốc viết "Lucy"). */
export const named = (s: string) => (now.avatar === "boy" ? s.replace(/\bLucy\b/g, "Luca") : s);

export function applyStyle(s: { avatar?: string; theme?: string }): void {
  const avatar = AVATARS.find((x) => x === s.avatar) ?? DEFAULT_STYLE.avatar, theme = THEMES.find((x) => x === s.theme) ?? DEFAULT_STYLE.theme;
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(KEY, JSON.stringify({ avatar, theme })); } catch { /* chế độ riêng tư: bỏ qua */ }
  if (avatar === now.avatar && theme === now.theme) return;
  now = { avatar, theme };
  subs.forEach((f) => f());
}
/** Lựa chọn lần trước trên máy này: màn hình chờ và đăng nhập đã đúng màu trước khi tải xong hồ sơ. */
export function restoreStyle(): void { try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s) applyStyle(s); } catch { /* dữ liệu hỏng: dùng mặc định */ } }
export const watchStyle = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

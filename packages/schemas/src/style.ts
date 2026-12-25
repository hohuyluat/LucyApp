/** Nhân vật chính và tông màu chủ đạo người chơi chọn được. Phần tử đầu là mặc định. */
export const AVATARS = ["girl", "boy"] as const;
export type Avatar = (typeof AVATARS)[number];
export const THEMES = ["sky", "mint", "lavender", "sunny", "pink"] as const;
export type Theme = (typeof THEMES)[number];

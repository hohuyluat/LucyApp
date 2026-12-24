/** Kiểu dữ liệu của không gian chủ đề, dùng chung cho server, trang HTML và cảnh 3D. */
export type ZoneTab = "explore" | "talk" | "photos" | "news" | "words" | "grammar" | "quiz";
/** Vùng đã có phòng 3D dựng riêng (three/RoomProps.tsx); vùng lạ dùng phòng thư viện. */
export const ROOM_IDS = ["OFFICE", "LOGISTICS", "AIRPORT", "HOTEL", "RESTAURANT", "SHOPPING", "HEALTH", "INTERVIEW", "TOEIC"] as const;
export const ZONE_TABS: ZoneTab[] = ["explore", "talk", "photos", "news", "words", "grammar", "quiz"];
/** Nguồn của một mẩu nội dung; hiện ngay cạnh mẩu đó và ở trang Nguồn dữ liệu. */
export interface Credit { by: string; license: string; url: string; license_url?: string }
export interface TopicPhoto { src: string; w: number; h: number; title: string; credit: Credit }
export interface TopicArticle { title: string; text: string[]; credit: Credit; /** bản dịch do NGƯỜI dịch (nếu đã có), từng đoạn khớp với `text` */ vi?: { text: string[]; by: string } }
export interface TopicWord { word: string; pos: string; phonetic: string | null; meaning_vi: string; photo: TopicPhoto | null; emoji: string | null; example: { en: string; vi: string | null } | null; /** LESSON = từ sẽ gặp trong bài học của vùng */ from: "LESSON" | "TOPIC"; credit: Credit | null }
export interface GrammarUse { before: string; target: string; after: string; note: string; vi: string | null }
export interface TopicGrammar { rule: string; uses: GrammarUse[] }
export interface ZoneSpace { zone: { zone_id: string; name_vi: string; min_level: number; unlocked: boolean; lesson_count: number }; photos: TopicPhoto[]; articles: TopicArticle[]; words: TopicWord[]; grammar: TopicGrammar[] }

/** Khoảng cách giữa từ được đánh dấu và phần sau: dấu câu đóng dính liền vào từ. */
export const gapBefore = (after: string) => (!after || /^[.,;:!?)]/.test(after) ? "" : " ");

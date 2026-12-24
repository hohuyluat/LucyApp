"use client";
/**
 * Cầu nối giữa giao diện bài học (React/HTML) và cảnh 3D phía sau. Cảnh đọc `stage` mỗi khung hình nên không cần render lại React.
 * File này không import three: trang chính dùng được mà không phải tải thư viện 3D.
 */
export interface StageState {
  phase: "cards" | "quiz" | "done" | "chest" | "final";
  /** câu đang làm và tổng số câu của chặng (quyết định Lucy chạy tới cổng nào) */
  q: number; total: number;
  /** kết quả câu hiện tại; null = chưa trả lời */
  result: "ok" | "bad" | null;
  /** tăng mỗi khi đổi thẻ từ: Lucy nhảy lên một cái */
  hop: number;
  /** rương đang mở/đã mở */
  open: boolean;
}
const fresh = (): StageState => ({ phase: "cards", q: 0, total: 1, result: null, hop: 0, open: false });
export const stage: StageState = fresh();
export const setStageState = (p: Partial<StageState>) => { Object.assign(stage, p); };
export const resetStage = () => { Object.assign(stage, fresh()); };

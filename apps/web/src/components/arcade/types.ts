import type { WornItem } from "@/components/ui/Mascot";
import type { ArcadeRound, ArcadeState, ArcadeStep } from "@lucy/game-engine";

/** Phần chung của hai game: khung (ArcadeSession) giữ mạng/điểm, game lo trình diễn và điều khiển một câu. */
export interface StageProps {
  round: ArcadeRound;
  index: number;
  total: number;
  /** null = đang chơi; chuỗi = đã trả lời (rỗng = hết giờ) */
  picked: string | null;
  /** kết quả bước vừa trả lời (điểm cộng, khiên…) */
  step: ArcadeStep | null;
  state: ArcadeState;
  /** người chơi đã đặt ngôi sao hy vọng cho câu hiện tại */
  hopeArmed: boolean;
  onToggleHope: () => void;
  onPick: (value: string) => void;
  /** cài đặt trợ năng: không giới hạn thời gian */
  unlimited: boolean;
  reduced: boolean;
  sfx: boolean;
  /** món đang mặc → vẽ lên nhân vật trong game */
  equipped: WornItem[];
}

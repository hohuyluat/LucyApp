import type { Block, Floor, Home, Spot2 } from "@lucy/game-engine";

/** Mặt bằng nhà Lucy: đồ đạc ở đâu, Lucy đứng/ngồi chỗ nào để làm từng việc, máy quay đặt đâu. Toán thuần (test ở test/house-plan.test.ts). */
export type P3 = [number, number, number];
/** Chỗ đứng: `face` = nhìn về điểm nào; `cam`/`aim` = máy quay. */
export interface Mark { at: Spot2; face: Spot2; cam: P3; aim: P3; /** nhìn lên/xuống vật này */ gaze?: P3 }
/** Chỗ ngồi/nằm: nhảy lên từ `from`; `y` = độ cao mặt ghế; `ry` = hướng mặt. */
export interface Seat { at: Spot2; y: number; ry: number; from: Spot2; cam: P3; aim: P3 }

export const AT = {
  bed: [-7.3, -4.2], mirror: [-5.2, -7.0], desk: [-3, -4.7], door: [0.2, -7.3], island: [3.7, -4.4], window: [3.7, -7.3], fridge: [8.7, -5.3], bath: [8.15, -1.3], basin: [8.95, 1.75], table: [3.4, 0], sofa: [-7.6, 1], tv: [-3.9, 0.3], radio: [-5.5, 5.9], guitar: [-9, 3.9], plant: [-8.7, 6.1], broom: [9.3, 3.5], box: [8.3, 5.8], mom: [5.9, 3.8],
} as const satisfies Record<string, Spot2>;
export const STEP_H = 0.9;
/** Bục gỗ sau bếp để Lucy với tới mặt bếp. */
export const STEP: Block = [1.7, -6.3, 5.9, -5.05];
/** Ghế kê chân trước bồn rửa mặt. */
export const STOOL: Block = [7.6, 1.3, 8.4, 2.2], STOOL_H = 0.3;
/** Độ cao sàn tại một điểm. */
export const ground = (x: number, z: number): number => (x > STOOL[0] && x < STOOL[2] && z > STOOL[1] && z < STOOL[3] ? STOOL_H : z < STEP[1] - 0.2 || z > STEP[3] + 0.1 || x > STEP[2] || x < STEP[0] - 0.55 ? 0 : x < STEP[0] ? STEP_H / 2 : STEP_H);

const R = 0.42, box = (x0: number, z0: number, x1: number, z1: number): Block => [x0 - R, z0 - R, x1 + R, z1 + R];
export const FLOOR: Floor = {
  x0: -9.2, z0: -6.7, x1: 9.2, z1: 6.9,
  blocks: [box(-8.6, -6.1, -6.0, -2.4), box(-4.45, -6.5, -1.55, -4), box(1.4, -5.0, 6, -3.8), box(7.9, -6.6, 9.8, -4.4), box(7.3, -3, 9.1, 0.4), box(8.5, 1.2, 9.6, 2.3), box(2.35, -1.05, 4.45, 1.05), box(2.95, -2.3, 3.85, -1.2), box(-8.5, -0.7, -6.8, 2.6), box(-4.6, -0.5, -3.2, 1.1), box(-6.1, 5.5, -4.9, 6.3), box(-9.6, 3.4, -8.5, 4.4), box(-9.2, 5.7, -8.2, 6.6), box(7.8, 5.3, 8.8, 6.3), box(5.62, 3.45, 6.2, 4.1)],
};

const BED: Omit<Mark, "gaze"> = { at: [-5.2, -3.4], face: [-7.3, -4], cam: [-2.3, 3.2, -0.5], aim: [-6.1, 1.3, -3.8] }, DESK: Omit<Mark, "gaze"> = { at: [-0.85, -4.6], face: [-3, -4.8], cam: [-1.1, 3, 1.7], aim: [-2, 1.4, -4.8] };
const BASIN: Omit<Mark, "gaze"> = { at: [8, 1.75], face: [9, 1.75], cam: [8.35, 2.6, 7.3], aim: [8.25, 1.35, 1.8] }, COOK: Omit<Mark, "gaze"> = { at: [3.95, -5.46], face: [3.95, 5], cam: [3.9, 3.35, 0.3], aim: [4, 2, -5.2] };
/** Theo `Did.go` của game-engine. */
export const MARKS: Record<string, Mark> = {
  here: { at: [0, 4.3], face: [0, 20], cam: [0, 3, 10.6], aim: [0, 1.15, 4.3] },
  mom: { at: [5.1, 3.92], face: AT.mom, cam: [4.9, 2.9, 9.9], aim: [5.3, 1.3, 3.9] },
  out: { at: [0.2, -6.1], face: [0.2, -9], cam: [1.4, 3, 0.6], aim: [0.2, 1.6, -6.4] },
  bed: BED, pillow: { ...BED, gaze: [-7.6, 1.2, -5.3] }, blanket: { ...BED, gaze: [-7.1, 1.1, -3.6] },
  desk: DESK, book: { ...DESK, gaze: [-3.6, 1, -4.6] }, lamp: { ...DESK, gaze: [-2.05, 1.7, -4.8] },
  chair: { at: [4.75, -1.9], face: [3.4, -1.7], cam: [4.4, 3, 4.6], aim: [4, 1.3, -1.4] },
  table: { at: [1.86, 0.1], face: AT.table, cam: [0.6, 3, 6.4], aim: [2.4, 1.3, 0], gaze: [3.2, 0.95, 0] }, cup: { at: [2.9, -5.46], face: [2.2, 5], cam: [2.5, 3.3, 0.2], aim: [2.5, 2, -5.2] }, plate: { at: [2.9, -5.46], face: [2.2, 5], cam: [2.5, 3.3, 0.2], aim: [2.5, 2, -5.2] },
  sofa: { at: [-5.7, 2.4], face: AT.sofa, cam: [-4.2, 3, 8.4], aim: [-6.4, 1.2, 1.5] },
  television: { at: [-5.15, 1.35], face: AT.tv, cam: [-6.3, 2.9, 7.2], aim: [-4.7, 1.4, 0.8], gaze: [-3.9, 1.6, 0.3] },
  radio: { at: [-6.6, 5.98], face: [-5.4, 5.9], cam: [-5.6, 2.7, 11.8], aim: [-6.1, 1.2, 5.9], gaze: [-5.5, 1.1, 5.9] },
  guitar: { at: [-7.2, 4.5], face: [-6.2, 12], cam: [-6.6, 2.7, 10.8], aim: [-7.2, 1.15, 4.5] },
  plant: { at: [-7.6, 6.12], face: AT.plant, cam: [-8.5, 2.6, 11.9], aim: [-7.85, 1.15, 6.1], gaze: [-8.7, 0.9, 6.1] },
  broom: { at: [4.1, 5.3], face: [3.6, 14], cam: [3.6, 2.9, 11.6], aim: [4, 1.05, 5.3] },
  box: { at: [7.3, 5.88], face: AT.box, cam: [6.9, 2.8, 11.7], aim: [7.5, 1, 5.8], gaze: [8.3, 0.7, 5.8] },
  door: { at: [0.7, -6.3], face: [0.1, -7.3], cam: [1.9, 3, 0.4], aim: [0.4, 1.6, -6.6] },
  window: { at: [3.3, -5.75], face: [3.7, -9], cam: [5.4, 3.6, -1.6], aim: [3.4, 2.7, -6.6], gaze: [4.6, 3.2, -12] },
  mirror: { at: [-5.2, -5.2], face: [-5.2, -9], cam: [-6.7, 2.75, -1.1], aim: [-5.35, 1.45, -6.4] },
  clock: { at: [6.5, -2.9], face: [8.3, -7.2], cam: [5.6, 3.1, 3.6], aim: [7.2, 2.9, -4.8], gaze: [8.4, 5.4, -7.1] },
  picture: { at: [-5, -1.6], face: [-7.4, -7.2], cam: [-4, 3.2, 4], aim: [-6.4, 2.9, -4.4], gaze: [-7.6, 5.3, -7.1] },
  bath: { at: [6.1, -0.9], face: AT.bath, cam: [5.2, 3.2, 5.2], aim: [7, 1.1, -0.9] },
  soap: BASIN, toothbrush: BASIN, towel: BASIN,
  sink: { at: [2.2, -5.46], face: [2.2, 5], cam: [2.5, 3.3, 0.2], aim: [2.5, 2, -5.2] }, kitchen: COOK,
  refrigerator: { at: [7.05, -4.5], face: [8.7, -5.25], cam: [6.1, 2.9, 1.5], aim: [7.8, 1.5, -5] },
  carpet: { at: [0, 1.5], face: [0, 20], cam: [0, 3, 8.6], aim: [0, 1.15, 1.5] },
};
const SOFA_RY = Math.PI / 2 - 0.25;
/** `ghế:dáng`. Nằm: đầu về phía −z của hướng `ry`. */
export const SEATS: Record<string, Seat> = {
  "sofa:SIT": { at: [-7.01, 1.12], y: 0.83, ry: SOFA_RY - 0.08, from: [-5.95, 1.45], cam: [-4.3, 2.6, 6.9], aim: [-6.85, 1.4, 1] },
  "sofa:LIE": { at: [-7.19, 0.85], y: 0.8, ry: -0.25, from: [-5.95, 1.45], cam: [-3.4, 4.1, 4.9], aim: [-7, 1.1, 0.9] },
  "chair:SIT": { at: [3.4, -1.6], y: 0.64, ry: 0, from: [4.6, -2], cam: [3.7, 2.3, 2.7], aim: [3.4, 1.25, -1.3] },
  "desk:SIT": { at: [-3, -5.75], y: 0.64, ry: 0, from: [-0.95, -5.7], cam: [-2.5, 2.6, -0.4], aim: [-2.95, 1.35, -5.3] },
  "bed:SIT": { at: [-6.14, -4.08], y: 1.1, ry: Math.PI / 2 - 0.1, from: [-5.2, -3.4], cam: [-3, 2.7, -0.5], aim: [-6.3, 1.65, -3.65] },
  "bed:LIE": { at: [-7.42, -4.58], y: 0.97, ry: 0.25, from: [-5.2, -3.6], cam: [-4.2, 5, -2.4], aim: [-7.25, 1.6, -4.75] },
  "carpet:SIT": { at: [0, 1.7], y: 0.28, ry: 0, from: [0, 2.6], cam: [0, 2.5, 8], aim: [0, 0.95, 1.7] },
  "carpet:LIE": { at: [0, 1.5], y: 0.02, ry: Math.PI / 2 - 0.35, from: [0, 2.6], cam: [0.5, 4.2, 7.2], aim: [0, 0.55, 1.5] },
  "bath:SIT": { at: [8.15, -2.3], y: 0.64, ry: -0.12, from: [6.2, -1.6], cam: [4.6, 3.3, 2.6], aim: [7.9, 1.35, -1.6] },
};
export const seatOf = (h: Pick<Home, "seat" | "posture">): Seat | null => (h.seat && h.posture !== "STAND" ? SEATS[`${h.seat}:${h.posture}`] ?? null : null);
/** Đi dạo, chạy quanh phòng. */
export const LAP: Spot2[] = [[-2.1, 3.4], [-3.4, 5.3], [0, 6.1], [3.6, 5.6], [1.4, 3], [0, 4.3]];
export const WIDE = { cam: [0, 6.2, 17] as P3, aim: [0, 1.9, -0.6] as P3 };
export const LAP_VIEW = { cam: [0, 4.6, 14.6] as P3, aim: [0, 1, 4] as P3 };
/** Xem ti vi: máy quay lần lượt thấy cả Lucy và ti vi, rồi nhìn qua vai Lucy. */
export const TV_VIEWS: { cam: P3; aim: P3 }[] = [{ cam: [-4.5, 3.3, 10.8], aim: [-5.55, 1.4, 0.6] }, { cam: [-8.7, 2.8, 4.6], aim: [-4.75, 1.5, 0.45] }, { cam: [-4.8, 2.2, 4.3], aim: [-7.05, 1.8, 1] }];
/** Màn hình dọc (điện thoại) hẹp ngang: đứng xa hơn, mỗi góc một nhân vật. */
export const TV_TALL: { cam: P3; aim: P3 }[] = [{ cam: [-4.6, 3.2, 9.8], aim: [-5.7, 1.35, 0.7] }, { cam: [-7.2, 2.6, 4.7], aim: [-4.05, 1.5, 0.45] }, { cam: [-4.6, 2.3, 4.6], aim: [-7.1, 1.75, 1] }];

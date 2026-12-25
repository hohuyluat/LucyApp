import type { Vec2 } from "./layout";

/** Cảnh 3D của từng tình huống ngoài phố (id trong STREET của game-engine): ai đứng đâu ở mỗi bước. Toán thuần, test ở test/street-plan.test.ts. */
export interface Cast { look: string; /** chỗ đứng sau khi xong 0, 1, 2… bước; thiếu thì giữ chỗ cuối */ at: Vec2[]; /** từ bước nào mới xuất hiện, từ bước nào thì khuất (vào xe, về nhà) */ from?: number; until?: number; /** đi tới từ đây lúc xuất hiện */ enter?: Vec2; /** nói lời đáp */ speaks?: boolean; mood?: "cry" }
export type Carry = "wallet" | "card" | "map" | "money" | "fruitbag" | "gloves" | "bottle" | "ticket" | "menu";
export interface Stage { me: Vec2[]; /** nhìn về đây khi không có ai để nhìn */ look: Vec2; cast: Cast[]; carry: (Carry | null)[]; road?: boolean }
const v = (x: number, z: number): Vec2 => ({ x, z }), ME = v(0, 6.2), YOU = v(-1.7, 6);
export const ROAD_Z = 6.35;
/** Tâm khu diễn: cư dân đi dạo trong vòng này thì tạm khuất. */
export const STAGE: Vec2 = v(-0.6, 8.6), STAGE_R = 8.4;
export const STAGES: Record<string, Stage> = {
  CROSS: { road: true, me: [v(0.4, 8.4), v(-0.1, 8.4), v(-0.1, 8.3), v(-0.1, 8.2), v(-0.1, 4.2)], look: v(-0.1, 4), cast: [{ look: "GRANNY", speaks: true, at: [v(-1.1, 8.1), v(-0.85, 8.2), v(-0.85, 8.2), v(-0.85, 8.1), v(-0.85, 4.1)] }], carry: [null] },
  TOURIST: { me: [ME], look: YOU, cast: [{ look: "TOURIST", speaks: true, at: [YOU] }], carry: [null, "map", null] },
  WALLET: { me: [v(-0.3, 6.6), v(-0.6, 6.2), v(-0.3, 6.2)], look: v(-1.2, 5.7), cast: [{ look: "TOM", speaks: true, from: 3, enter: v(-5, 4.6), at: [v(-1.9, 6)] }], carry: [null, "wallet", "card", "wallet", null] },
  FRUIT: { me: [ME], look: v(-1.9, 5), cast: [{ look: "SELLER", speaks: true, at: [v(-2.3, 4.3)] }], carry: [null, null, null, "money", "fruitbag"] },
  TRASH: { me: [ME, ME, v(-0.7, 6), v(-1.1, 5.7), v(-0.6, 4)], look: v(-1.9, 5.2), cast: [], carry: [null, "gloves", "bottle", "gloves", null] },
  CHILD: { me: [ME], look: YOU, cast: [{ look: "ANNA", speaks: true, mood: "cry", at: [v(-1.4, 6), v(-1.4, 6), v(-1.4, 6), v(-1.4, 6), v(-1.9, 5.8)] }, { look: "ANNAMOM", from: 3, enter: v(-5.6, 4.6), at: [v(-3.2, 4.8), v(-3.2, 4.8), v(-3.2, 4.8), v(-3.2, 4.8), v(-2.6, 5.6)] }], carry: [null] },
  BUS: { road: true, me: [v(0.7, 8.4)], look: v(-1.2, 8.1), cast: [{ look: "GRANNY", speaks: true, at: [v(-0.8, 8.1)] }, { look: "RIDER", until: 2, at: [v(-2.1, 8.05), v(-2.1, 8.05), v(-1.3, 7.2)] }], carry: [null, null, null, "ticket", null] },
  CAFE: { me: [ME], look: YOU, cast: [{ look: "WAITER", speaks: true, at: [v(-1.8, 5.8)] }], carry: [null, "menu", "menu", null] },
};
/** Trên sân khấu, máy quay đứng phía +z: người đứng nghiêng quay mặt thêm một chút về máy cho thấy nét mặt. */
export const towardCamera = (face: number): number => { const f = Math.atan2(Math.sin(face), Math.cos(face)); return f - Math.sign(f) * Math.min(0.6, Math.abs(f) * 0.35); };
/** Phần tử thứ `i`, hết thì lấy phần tử cuối. */
export const pick = <T,>(list: readonly T[], i: number): T => list[Math.min(i, list.length - 1)]!;
export const onStage = (p: Vec2): boolean => Math.hypot(p.x - STAGE.x, p.z - STAGE.z) < STAGE_R;

import * as THREE from "three";
import type { V3 } from "./acting";

/**
 * Khung người của mọi nhân vật (Lucy, Mom, cư dân): số đo và mặt cong dùng chung cho thân, tóc, quần áo, phụ kiện.
 * Chân ở y = 0, mặt hướng +z, cao ~1,85 kể cả tóc. Đầu to, thân nhỏ, tay chân ngắn có khuỷu và gối.
 * Đổi số ở đây thì tóc (Hair), quần áo (Clothes), phụ kiện (Wear) đều phải xem lại.
 */
/** Trục quay của cổ; tâm đầu ở trên trục này `HEAD_UP`. */
export const NECK = 0.9, HEAD_UP = 0.44, HEAD_Y = NECK + HEAD_UP;
/** Gốc tay (vai) và gốc chân (hông), phía phải của nhân vật là x dương trong cảnh; `side` = ±1. */
export const SHOULDER: V3 = [0.235, 0.825, 0], HIP: V3 = [0.115, 0.4, 0];
/** Độ dài đoạn: bắp tay, cẳng tay (tới cổ tay), đùi, cẳng chân (tới cổ chân); cổ chân cao `ANKLE` so với đất. */
export const UPPER = 0.25, FORE = 0.24, THIGH = 0.17, SHIN = 0.16, ANKLE = 0.07;
/** Bán kính tay, chân để làm tay áo, ống quần. */
export const ARM_R = 0.062, LEG_R = 0.085;

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Điểm trên mặt đầu (gốc = tâm đầu) theo điểm (x, y, z) của khối cầu đơn vị: má phính, cằm nhỏ tròn, gáy tròn. `grow` = phồng ra (tóc, mũ). */
export const headAt = (x: number, y: number, z: number, grow = 0): V3 => {
  // nửa dưới đầy đặn như bánh bao (đường cong mũ 2,4 thay vì 2), cằm thu lại một chút
  const t = Math.min(0.995, Math.max(0, -y)), full = Math.pow(1 - Math.pow(t, 2.4), 1 / 2.4) / Math.sqrt(1 - t * t), front = smooth(-0.3, 0.6, z), cheek = smooth(0.3, -0.35, y) * smooth(-1, -0.4, y), jaw = 1 - 0.13 * smooth(-0.3, -1, y);
  const r = 1 + grow; return [x * (0.448 + 0.024 * cheek) * full * jaw * r, y * (y > 0 ? 0.45 : 0.415) * r, z * (z > 0 ? 0.405 : 0.43) * full * (z > 0 ? jaw : 0.94 * jaw) * r + 0.022 * cheek * front];
};
/** Điểm trên mặt thân (tọa độ nhân vật, y = 0 ở đất) theo khối cầu đơn vị: vai xuôi, bụng tròn nhẹ, hông vừa. */
export const torsoAt = (x: number, y: number, z: number, grow = 0): V3 => {
  const w = 1 - 0.3 * smooth(0.25, 1, y) + 0.06 * smooth(0.2, -0.5, y), belly = Math.max(0, z) * 0.035 * smooth(0.5, -0.1, y);
  return [x * (0.245 * w + grow), 0.625 + y * (0.31 + grow), z * (0.19 * w + grow) + belly];
};
const shape = (f: (x: number, y: number, z: number) => V3, w = 48, h = 36) => {
  const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i)));
  g.computeVertexNormals(); return g;
};
export const HEAD = shape((x, y, z) => headAt(x, y, z)), TORSO = shape((x, y, z) => torsoAt(x, y, z));

/* ---------- ngoại hình: dữ liệu, không phải hình ---------- */
export type HairStyle = "bob" | "ponytail" | "twinTails" | "bun" | "longWavy" | "pixie" | "braids" | "short" | "curly" | "sidePart" | "mama";
export type OutfitId = "lucy" | "luca" | "mom" | "hotel" | "pilot" | "chef" | "shop" | "nurse" | "suit" | "office" | "warehouse" | "teacher" | "dress";
export interface Look {
  skin: string; hair: HairStyle; hairColor: string; /** tròng mắt: đậm, sáng */ eyes: [string, string]; outfit: OutfitId;
  /** người lớn cao hơn trẻ em một chút (nhân tỉ lệ) */ scale?: number; blush?: string; glasses?: boolean; lashes?: boolean; beard?: boolean;
}
/** Chỗ gắn quần áo. Hệ tọa độ: torso = nhân vật (y = 0 ở đất); head = tâm đầu; upper/fore/thigh/shin = gốc đoạn, đoạn chạy xuống −y; foot = cổ chân, mũi giày hướng +z. */
export type Slot = "torso" | "head" | "upper" | "fore" | "thigh" | "shin" | "foot";

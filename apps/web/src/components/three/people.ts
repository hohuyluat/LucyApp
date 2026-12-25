import { styleNow } from "@/lib/style";
import type { Look } from "./figure";

/** Ngoại hình của Lucy và mọi cư dân (theo `id` trong NPCS của game-engine). */
export const LOOKS: Record<string, Look> = {
  LUCY: { skin: "#ffd9bf", hair: "bob", hairColor: "#6b3f2a", eyes: ["#5a3a8c", "#b99af2"], outfit: "lucy", lashes: true, blush: "#ff9a9a" },
  LUCA: { skin: "#ffd9bf", hair: "sidePart", hairColor: "#5b3a28", eyes: ["#23589a", "#86c4f7"], outfit: "luca", blush: "#ffab98" },
  MOM: { skin: "#ffd3b5", hair: "mama", hairColor: "#5a3324", eyes: ["#6a3f22", "#c08a55"], outfit: "mom", scale: 1.12, lashes: true, blush: "#ff9a9a" },
  MIA: { skin: "#ffdcc6", hair: "twinTails", hairColor: "#e89ab8", eyes: ["#a03a63", "#ff9cc4"], outfit: "hotel", lashes: true },
  ZOE: { skin: "#f6c79d", hair: "ponytail", hairColor: "#c9622a", eyes: ["#2f6a4a", "#8fd6a4"], outfit: "pilot", lashes: true },
  LEO: { skin: "#ffd4b0", hair: "sidePart", hairColor: "#e0b04a", eyes: ["#2a5f9c", "#8cc8f5"], outfit: "chef" },
  NORA: { skin: "#ffe0cf", hair: "longWavy", hairColor: "#8a6fc4", eyes: ["#4a3a8c", "#b3a0f5"], outfit: "shop", lashes: true },
  PAM: { skin: "#f3c09a", hair: "bun", hairColor: "#2b2530", eyes: ["#4a2f22", "#a87650"], outfit: "nurse", lashes: true },
  FINN: { skin: "#ffd9bf", hair: "curly", hairColor: "#a8452a", eyes: ["#2f6a4a", "#8fd6a4"], outfit: "suit" },
  MAX: { skin: "#c98a5e", hair: "short", hairColor: "#2a1c18", eyes: ["#3a2418", "#8a5a38"], outfit: "office" },
  BEN: { skin: "#e8b088", hair: "short", hairColor: "#5a3a22", eyes: ["#4a3018", "#a87645"], outfit: "warehouse", scale: 1.08, beard: true },
  KIKI: { skin: "#ffd9bf", hair: "braids", hairColor: "#3f4f78", eyes: ["#2a4a7c", "#8cb4e8"], outfit: "teacher", glasses: true, lashes: true },
};
/** Người chỉ xuất hiện trong các tình huống ngoài phố (street-plan.ts). */
export const CAST: Record<string, Look> = {
  GRANNY: { skin: "#f6cfb2", hair: "bun", hairColor: "#e4e0ea", eyes: ["#5a4a3c", "#a8917a"], outfit: "teacher", glasses: true, blush: "#ffa59a" },
  TOURIST: { skin: "#ffe0cf", hair: "ponytail", hairColor: "#f0c65a", eyes: ["#2a6f9c", "#8cd0f5"], outfit: "shop", lashes: true },
  TOM: { skin: "#ffd4b0", hair: "short", hairColor: "#7a4a2a", eyes: ["#2f5a4a", "#8fc6a4"], outfit: "suit", scale: 1.08, beard: true },
  SELLER: { skin: "#e8b088", hair: "curly", hairColor: "#4a2a1c", eyes: ["#4a3018", "#a87645"], outfit: "mom", scale: 1.08, lashes: true },
  ANNA: { skin: "#ffdcc6", hair: "braids", hairColor: "#a8452a", eyes: ["#2f6a4a", "#8fd6a4"], outfit: "lucy", scale: 0.74, lashes: true, blush: "#ff8f86" },
  ANNAMOM: { skin: "#ffdcc6", hair: "longWavy", hairColor: "#a8452a", eyes: ["#2f6a4a", "#8fd6a4"], outfit: "dress", scale: 1.1, lashes: true },
  RIDER: { skin: "#c98a5e", hair: "short", hairColor: "#2a1c18", eyes: ["#3a2418", "#8a5a38"], outfit: "office", scale: 1.05 },
  WAITER: { skin: "#ffd9bf", hair: "sidePart", hairColor: "#3a2a24", eyes: ["#4a3018", "#a87645"], outfit: "suit", scale: 1.05 },
};
/** Nhân vật chính theo lựa chọn của người chơi. */
export const hero3d = (): Look => LOOKS[styleNow().avatar === "boy" ? "LUCA" : "LUCY"]!;

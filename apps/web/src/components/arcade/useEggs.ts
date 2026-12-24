"use client";
import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/sfx";
import type { StageProps } from "./types";
import { useChoiceKeys, useQuest } from "./useQuest";

/** Thời gian trứng rơi vào sân đầu mỗi câu; bắn trong lúc này sẽ chờ trứng yên chỗ. */
export const DROP_MS = 650;

export interface EggHandlers {
  /** gọi mỗi khung hình sau khi `progress` đổi */
  tick?: () => void;
  /** bắn thẳng quả trứng thứ i (phím 1–4) */
  shoot: (i: number) => void;
  /** xoay hướng ngắm (← →) */
  turn: (d: -1 | 1) => void;
  /** bắn theo hướng đang ngắm (Space) */
  fire: () => void;
}

/** Luật của Bắn trứng bản 2D: thêm bắn trượt vào luật chung ở useQuest. Bản 3D (DragonRide) dùng thẳng useQuest. */
export function useEggs(p: StageProps, on: EggHandlers) {
  const { round, onPick, sfx } = p;
  const g = useQuest(p, { ms: (boss, index) => (boss ? 22_000 : Math.max(8_000, 14_000 - index * 600)), ready: DROP_MS, tick: on.tick });
  const firing = useRef(false);
  const [miss, setMiss] = useState(0);
  useEffect(() => { firing.current = false; setMiss(0); }, [round.rid]);
  /** Đạn đã tới nơi: trúng quả thứ i, hoặc trượt (-1) làm ổ sụp nhanh hơn. */
  function land(i: number) {
    firing.current = false;
    if (i >= 0) { playSfx("crack", sfx); onPick(round.options[i]!); return; }
    playSfx("miss", sfx); setMiss((m) => m + 1);
    g.progress.current = Math.min(0.98, g.progress.current + 0.07);
  }
  useChoiceKeys(p, g, on.shoot, (k) => {
    if (k === "arrowleft" || k === "a") on.turn(-1);
    else if (k === "arrowright" || k === "d") on.turn(1);
    else if (k === " ") on.fire();
    else return false;
    return true;
  });
  return { ...g, firing, miss, land };
}
export type Eggs = ReturnType<typeof useEggs>;

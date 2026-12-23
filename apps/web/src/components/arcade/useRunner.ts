"use client";
import { useEffect, useRef, useState } from "react";
import { speedBonusOf } from "@lucy/game-engine";
import { haptic, playSfx } from "@/lib/sfx";
import type { StageProps } from "./types";

export const NITRO_MAX = 3;
export const JUMP_MS = 720;
/** Khi không giới hạn thời gian, cổng dừng ở đây chờ người chơi chọn. */
const CALM_STOP = 0.3;
export const LANE_TINT = ["#42b8ff", "#c79bff", "#ffb52e"];
export const SCENES = ["meadow", "desert", "snow"] as const;
export type Scene = (typeof SCENES)[number];
export const sceneOf = (index: number): Scene => SCENES[Math.min(2, Math.floor(index / 4))]!;

export type Kind = "star" | "rock" | "log";
export interface Item { id: number; lane: number; z: number; kind: Kind; hit: boolean }
/** Trạng thái đổi theo từng khung hình (không qua React). `z`: 1 = cổng ở cuối đường, 0 = cổng tới chỗ Lucy. */
export interface RunnerLive { z: number; jumpUntil: number; boost: boolean; picked: string | null; rid: string; t0: number; items: Item[] }
let uid = 1;

/** Sao hứng được; đá/khúc gỗ phải nhảy qua hoặc đổi làn. Luôn chừa quãng trống trước cổng để người chơi kịp chọn làn. */
const spawn = (): Item[] => [0.84, 0.66, 0.5, 0.36].flatMap((z) => {
  const lane = Math.floor(Math.random() * 3);
  const out: Item[] = [{ id: uid++, lane, z, kind: "star", hit: false }];
  if (Math.random() < 0.75) out.push({ id: uid++, lane: (lane + 1 + Math.floor(Math.random() * 2)) % 3, z: z + 0.04, kind: Math.random() < 0.5 ? "rock" : "log", hit: false });
  return out;
});

/**
 * Luật của game Vượt chướng ngại, dùng chung cho bản 2D (ObstacleRun) và 3D (Runner3D) để hai bản luôn chơi giống nhau.
 * `axis`: "y" = làn xếp dọc (↑ ↓ đổi làn, → tăng tốc), "x" = làn xếp ngang (← → đổi làn, ↑ tăng tốc).
 * `paint` chạy sau mỗi khung hình (bản 2D dùng để đặt vị trí DOM).
 */
export function useRunner({ round, index, picked, onPick, unlimited, reduced, sfx }: StageProps, axis: "x" | "y", paint?: (live: RunnerLive) => void) {
  const live = useRef<RunnerLive>({ z: 1, jumpUntil: 0, boost: false, picked: null, rid: "", t0: 0, items: [] });
  const [lane, setLane] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [nitro, setNitro] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [speedTier, setSpeedTier] = useState(50);
  const [jumping, setJumping] = useState(false);
  const [hurt, setHurt] = useState(false);
  const [bumped, setBumped] = useState(0);
  const [boosting, setBoosting] = useState(false);
  const [pops, setPops] = useState<{ id: number; kind: "star" | "bump" }[]>([]);
  const done = picked !== null;
  const boss = round.kind === "GRAMMAR";
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const paintRef = useRef(paint);
  paintRef.current = paint;
  live.current.picked = picked;
  const cfg = useRef({ unlimited, reduced, sfx, index, boss, round, lane });
  cfg.current = { unlimited, reduced, sfx, index, boss, round, lane };

  useEffect(() => {
    const L = live.current;
    L.rid = round.rid; L.z = 1; L.boost = false; L.jumpUntil = 0; L.t0 = performance.now();
    const list = unlimited ? [] : spawn();
    L.items = list;
    setItems(list); setHint(null); setSpeedTier(50); setJumping(false); setBoosting(false); setPops([]);
  }, [round.rid, unlimited]);

  useEffect(() => {
    if (nitro < NITRO_MAX || done) return;
    setHint(round.options.find((o) => o !== round.answer) ?? null);
    setNitro(0);
    playSfx("combo", sfx);
  }, [nitro, done, round, sfx]);

  const pop = (kind: "star" | "bump") => {
    const id = uid++;
    setPops((p) => [...p.slice(-2), { id, kind }]);
    setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 1000);
  };

  useEffect(() => {
    let last = performance.now(), raf = 0;
    const loop = (now: number) => {
      const L = live.current, c = cfg.current;
      const dt = document.hidden ? 0 : Math.min(100, now - last);
      last = now;
      if (L.picked === null && L.rid === c.round.rid) {
        const duration = (c.boss ? 1.6 : 1) * Math.max(6_000, 10_500 - c.index * 350);
        const dz = (dt / duration) * (L.boost ? 3.5 : 1);
        L.z = Math.max(c.unlimited ? CALM_STOP : 0, L.z - dz);
        if (!c.unlimited) setSpeedTier(speedBonusOf(now - L.t0));
        const airborne = now < L.jumpUntil;
        for (const it of L.items) {
          it.z -= dz;
          if (it.hit || it.z > 0.015) continue;
          it.hit = true;
          if (it.lane !== c.lane) continue;
          if (it.kind === "star") { setNitro((n) => Math.min(NITRO_MAX, n + 1)); playSfx("coin", c.sfx); haptic(8, !c.reduced); pop("star"); }
          else if (!airborne) {
            setNitro((n) => Math.max(0, n - 2));
            L.z = Math.min(1, L.z + 0.09); // vấp: mất đà, cổng lùi xa
            setBumped((b) => b + 1);
            setHurt(true); setTimeout(() => setHurt(false), 460);
            playSfx("crash", c.sfx); haptic([30, 30, 50], !c.reduced); pop("bump");
          }
        }
        if (L.z <= 0) pickRef.current(c.round.options[c.lane]!);
      }
      paintRef.current?.(L);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const go = (d: number) => { if (!done) setLane((l) => Math.max(0, Math.min(2, l + d))); };
  function jump() {
    if (done || unlimited) return;
    const now = performance.now();
    if (now < live.current.jumpUntil) return;
    live.current.jumpUntil = now + JUMP_MS;
    setJumping(true);
    setTimeout(() => setJumping(false), JUMP_MS);
    playSfx("whoosh", sfx);
  }
  function boost() {
    if (done || unlimited) return;
    live.current.boost = true;
    setBoosting(true);
    playSfx("combo", sfx);
  }
  function choose(i: number) {
    if (done) return;
    if (unlimited) { setLane(i); onPick(round.options[i]!); return; }
    if (i === lane) boost(); else setLane(i);
  }
  const act = useRef({ jump, boost, choose, go });
  act.current = { jump, boost, choose, go };
  useEffect(() => {
    const [prev, next, fast] = axis === "y" ? [["arrowup", "w"], ["arrowdown", "s"], ["arrowright", "d"]] : [["arrowleft", "a"], ["arrowright", "d"], ["arrowup", "w"]];
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (prev!.includes(k)) act.current.go(-1);
      else if (next!.includes(k)) act.current.go(1);
      else if (e.key === " ") { if ((e.target as HTMLElement).closest("button")) return; act.current.jump(); }
      else if (fast!.includes(k)) act.current.boost();
      else if (["1", "2", "3"].includes(e.key)) act.current.choose(Number(e.key) - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [axis]);

  return { live, lane, items, nitro, hint, speedTier, jumping, hurt, bumped, boosting, pops, done, ok: picked === round.answer, boss, go, jump, boost, choose };
}
export type Runner = ReturnType<typeof useRunner>;

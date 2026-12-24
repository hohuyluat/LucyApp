"use client";
import { useEffect, useRef, useState } from "react";
import { speedBonusOf } from "@lucy/game-engine";
import { playSfx } from "@/lib/sfx";
import type { StageProps } from "./types";

const FREEZE_MS = 4500;

export interface QuestOpts {
  /** thời gian một câu (ms) */
  ms: (boss: boolean, index: number) => number;
  /** khoảng vào sân đầu mỗi câu, chưa tính giờ */
  ready?: number;
  /** hệ số nới ngưỡng thưởng tốc độ, phải khớp ARCADE_SPEC[game].pace */
  pace?: number;
  /** gọi mỗi khung hình sau khi `progress` đổi */
  tick?: () => void;
}

/**
 * Luật chung của một câu hỏi có đồng hồ, dùng cho mọi game chọn đáp án (2D lẫn 3D): đếm giờ, đóng băng (Q), soi đáp án (E), hết giờ.
 * Điểm và mạng do ArcadeSession/server tính.
 */
export function useQuest({ round, index, total, picked, state, onPick, unlimited, sfx }: StageProps, o: QuestOpts) {
  const boss = round.kind === "GRAMMAR", finale = boss && index === total - 1;
  const done = picked !== null, hit = picked === round.answer, hitIdx = picked ? round.options.indexOf(picked) : -1;
  /** 0 → 1: hết giờ */
  const progress = useRef(0), frozenFor = useRef(0), readyAt = useRef(0);
  const [frozen, setFrozen] = useState(false);
  const [freezes, setFreezes] = useState(1);
  const [halves, setHalves] = useState(1);
  const [hidden, setHidden] = useState<string[]>([]);
  const [speedTier, setSpeedTier] = useState(50);
  const pickRef = useRef(onPick), opt = useRef(o);
  pickRef.current = onPick; opt.current = o;

  useEffect(() => { if (state.combo > 0 && state.combo % 3 === 0) { setFreezes((c) => Math.min(3, c + 1)); setHalves((c) => Math.min(3, c + 1)); } }, [state.combo]);
  useEffect(() => { if (boss) playSfx("boss", sfx); }, [round.rid, boss, sfx]);
  useEffect(() => {
    progress.current = 0; frozenFor.current = 0;
    readyAt.current = performance.now() + (opt.current.ready ?? 0);
    setFrozen(false); setHidden([]); setSpeedTier(50);
    opt.current.tick?.();
  }, [round.rid]);
  useEffect(() => {
    if (done || unlimited) return;
    const duration = opt.current.ms(boss, index);
    let last = performance.now(), raf = 0, elapsed = 0;
    const loop = (now: number) => {
      const dt = document.hidden ? 0 : Math.min(100, now - last);
      last = now;
      if (now >= readyAt.current) {
        elapsed += dt;
        if (frozenFor.current > 0) { frozenFor.current -= dt; if (frozenFor.current <= 0) setFrozen(false); }
        else progress.current = Math.min(1, progress.current + dt / duration);
        setSpeedTier(speedBonusOf(elapsed, opt.current.pace));
      }
      opt.current.tick?.();
      if (progress.current >= 1) { pickRef.current(""); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [round.rid, done, unlimited, boss, index]);

  function freeze() {
    if (freezes <= 0 || done || unlimited || frozen) return;
    setFreezes((c) => c - 1); frozenFor.current = FREEZE_MS; setFrozen(true); playSfx("freeze", sfx);
  }
  function half() {
    if (halves <= 0 || done || hidden.length) return;
    setHalves((c) => c - 1);
    setHidden(round.options.filter((x) => x !== round.answer).slice(0, Math.max(1, round.options.length - 2)));
    playSfx("star", sfx);
  }
  const act = useRef({ freeze, half });
  act.current = { freeze, half };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === "q") act.current.freeze(); else if (k === "e") act.current.half(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return { boss, finale, done, hit, hitIdx, progress, readyAt, frozen, freezes, halves, hidden, speedTier, freeze, half };
}
export type Quest = ReturnType<typeof useQuest>;

/** Phím 1–4 chọn thẳng đáp án thứ i; phím khác chuyển cho `other` (trả true nếu đã xử lý). */
export function useChoiceKeys(p: StageProps, g: Quest, choose: (i: number) => void, other?: (key: string, e: KeyboardEvent) => boolean) {
  const cb = useRef<(e: KeyboardEvent) => void>(() => {});
  cb.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === " " && (e.target as HTMLElement).closest("button")) return;
    const n = Number(e.key);
    if (n >= 1 && n <= p.round.options.length) { if (!g.done && !g.hidden.includes(p.round.options[n - 1]!)) choose(n - 1); return; }
    if (other?.(e.key.toLowerCase(), e)) e.preventDefault();
  };
  useEffect(() => { const h = (e: KeyboardEvent) => cb.current(e); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);
}

/** Phím mũi tên/WASD đang giữ → hướng (x phải, y lên). */
export function useHeldKeys() {
  const held = useRef(new Set<string>());
  useEffect(() => {
    const S = held.current, MOVE = ["arrowleft", "arrowright", "arrowup", "arrowdown", "a", "d", "w", "s"];
    const down = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (!MOVE.includes(k) || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); S.add(k); };
    const up = (e: KeyboardEvent) => { S.delete(e.key.toLowerCase()); }, clear = () => S.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", clear);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", clear); };
  }, []);
  return () => {
    const S = held.current, on = (...k: string[]) => (k.some((x) => S.has(x)) ? 1 : 0);
    return { x: on("arrowright", "d") - on("arrowleft", "a"), y: on("arrowup", "w") - on("arrowdown", "s") };
  };
}

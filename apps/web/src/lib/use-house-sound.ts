"use client";
import { useEffect } from "react";
import type { Act } from "@lucy/game-engine";
import { AT_BEAK, BITE, SIP } from "@/components/three/acting";
import { loop, shot, type Loop, type Shot } from "./foley";
import { actNow, type HouseState } from "./home-store";
import { tune } from "./tv";

/** Tiếng theo việc đang làm: kéo dài (vòi nước, ngáy, đàn) hoặc lặp theo nhịp động tác. */
const HUM: Partial<Record<Act, Loop>> = { wash: "tap", water: "tap", bath: "drip", sleep: "snore", guitar: "guitar" };
const BEAT: Partial<Record<Act, [name: Shot, every: number, first: number]>> = { eat: ["munch", BITE, AT_BEAK + 0.15], drink: ["gulp", SIP, 0.7], brush: ["rub", 0.31, 0.1], clean: ["rub", 0.52, 0.2], sweep: ["sweep", 0.67, 0.1], cry: ["sniff", 2.4, 0.5], laugh: ["purr", 1.1, 0.1], jump: ["hop", 0.555, 0.5], dance: ["hop", 0.5, 0.25] };
const ONCE: Partial<Record<Act, [name: Shot, at: number]>> = { press: ["click", 0.45], open: ["door", 0.35], take: ["click", 0.5], put: ["click", 0.6] };

/** Ti vi, đài và mọi tiếng động trong nhà; tắt âm thanh trong cài đặt thì im hết (ti vi vẫn có hình). */
export function useHouseSound(h: HouseState, sound: boolean): void {
  const { tv, channel, volume, radio } = h.shown, act = actNow(h), n = h.play?.n ?? 0, live = h.on || h.over, cooking = act === "cook" && h.on && !h.over, wet = ["soup", "rice", "tea", "coffee"].includes(h.play?.food[0] ?? "");
  useEffect(() => { tune(tv, channel, volume, sound); }, [tv, channel, volume, sound]);
  useEffect(() => () => tune(false, 0, 0, false), []);
  useEffect(() => (radio && sound && volume > 0 ? loop("radio", [0, 0.35, 0.7, 1.2][volume]) : undefined), [radio, sound, volume]);
  useEffect(() => {
    if (!sound || !live) return;
    const off: (() => void)[] = [], hum = HUM[act], beat = BEAT[act], once = ONCE[act];
    if (hum) off.push(loop(hum, act === "sleep" ? 0.8 : 1));
    if (beat) { let id: ReturnType<typeof setTimeout>; const go = () => { shot(beat[0], !document.hidden); id = setTimeout(go, beat[1] * 1000); }; id = setTimeout(go, beat[2] * 1000); off.push(() => clearTimeout(id)); }
    if (once && !h.over) { const id = setTimeout(() => shot(once[0], true), once[1] * 1000); off.push(() => clearTimeout(id)); }
    return () => off.forEach((f) => f());
  }, [act, n, live, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (cooking && sound ? loop(wet ? "boil" : "sizzle") : undefined), [cooking, sound, wet]);
}

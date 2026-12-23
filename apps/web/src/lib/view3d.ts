"use client";
import { useMemo, useSyncExternalStore } from "react";
import type { Me } from "./api";

/** Chọn giao diện 2D/3D. Lựa chọn lưu theo THIẾT BỊ (localStorage) vì phụ thuộc máy mạnh hay yếu, không phụ thuộc tài khoản. */
export type ViewPref = "2d" | "3d";
const KEY = "lucy.view";
const listeners = new Set<() => void>();
let failed = false; // WebGL hỏng giữa chừng → dùng 2D tới khi tải lại trang
let gl: boolean | null = null;

export interface ViewInput { flag: boolean; reduced: boolean; webgl: boolean; weak: boolean; pref: ViewPref | null }
/** `available`: có được đổi sang 3D không; `on`: đang dùng 3D. Người dùng chưa chọn thì máy yếu mặc định 2D. */
export function decideView(i: ViewInput): { available: boolean; on: boolean } {
  const available = i.flag && i.webgl && !i.reduced;
  return { available, on: available && (i.pref ? i.pref === "3d" : !i.weak) };
}

function hasWebGL(): boolean {
  if (gl !== null) return gl;
  try {
    const ctx = document.createElement("canvas").getContext("webgl2");
    gl = !!ctx;
    ctx?.getExtension("WEBGL_lose_context")?.loseContext(); // trả lại ngay, trình duyệt giới hạn số context
  } catch { gl = false; }
  return gl;
}
const isWeak = () => (navigator.hardwareConcurrency ?? 8) <= 2 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2;
const readPref = (): ViewPref | null => { try { const v = localStorage.getItem(KEY); return v === "2d" || v === "3d" ? v : null; } catch { return null; } };
const emit = () => listeners.forEach((l) => l());

let memPref: ViewPref | null = null; // chế độ riêng tư không ghi được localStorage
export function setViewPref(v: ViewPref) { memPref = v; try { localStorage.setItem(KEY, v); } catch { /* bỏ qua */ } emit(); }
export function markView3DFailed() { failed = true; emit(); }

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const snapshot = () => `${failed ? 1 : 0}:${readPref() ?? memPref ?? ""}`;

export function useView3D(me: Me) {
  const snap = useSyncExternalStore(subscribe, snapshot, () => "1:");
  const flag = me.flags.world3d_enabled, reducedSetting = !!me.settings.reduced_effects;
  return useMemo(() => {
    const [bad, pref] = snap.split(":");
    if (bad === "1") return { available: false, on: false };
    const reduced = reducedSetting || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return decideView({ flag, reduced, webgl: flag && !reduced && hasWebGL(), weak: isWeak(), pref: (pref || null) as ViewPref | null });
  }, [snap, flag, reducedSetting]);
}

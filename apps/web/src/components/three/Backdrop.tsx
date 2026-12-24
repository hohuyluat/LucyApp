"use client";
import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useSession } from "@/components/SessionProvider";
import type { WornItem } from "@/components/ui/Mascot";
import { markView3DFailed, useView3D } from "@/lib/view3d";
import { SceneBoundary } from "./SceneBoundary";
import type { ShowTheme } from "./Showroom";

// File này không import three trực tiếp: các trang dùng nó mà không phải tải thư viện 3D khi chạy bản 2D.
const Showroom = dynamic(() => import("./Showroom"), { ssr: false });

/** Trang có cảnh 3D phủ màn hình: thanh điều hướng thu gọn để nhường chỗ. Trả về true khi đang dùng 3D. */
export function useStage(): boolean {
  const { me, setOnStage } = useSession();
  const on = useView3D(me).on;
  useEffect(() => { setOnStage(on); return () => setOnStage(false); }, [on, setOnStage]);
  return on;
}

export function Backdrop({ on, theme, items, cheer }: { on: boolean; theme: ShowTheme; items: WornItem[]; cheer?: number }) {
  return on ? <SceneBoundary fallback={null} onFail={markView3DFailed}><Showroom theme={theme} items={items} cheer={cheer} /></SceneBoundary> : null;
}

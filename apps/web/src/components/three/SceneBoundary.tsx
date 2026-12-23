"use client";
import { Component, type ReactNode } from "react";

// Ở file riêng, không import three: trang chính dùng component này mà không phải tải thư viện 3D.
/** Cảnh 3D hỏng (không tạo được WebGL, tải chunk lỗi) → hiện `fallback`, không làm sập trang. */
export class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode; onFail?: () => void }, { bad: boolean }> {
  override state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  override componentDidCatch() { this.props.onFail?.(); }
  override render() { return this.state.bad ? this.props.fallback : this.props.children; }
}

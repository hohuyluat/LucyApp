"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_STYLE, styleNow, watchStyle, type Style } from "./style";

export const useStyle = (): Style => useSyncExternalStore(watchStyle, styleNow, () => DEFAULT_STYLE);

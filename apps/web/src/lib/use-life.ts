"use client";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useSession } from "@/components/SessionProvider";
import { api, newKey } from "./api";
import type { ClaimResult, LifeState, LifeWord, LifeWorld } from "./life";

/** Trạng thái sống dùng chung cho thị trấn, phòng và nhà: chuyển trang không phải tải lại. */
let owner = "", state: LifeState | null = null, skew = 0;
let world: { words: Map<string, LifeWord>; places: Record<string, string[]> } | null = null, loading: Promise<void> | null = null;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((l) => l()); };
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export function putLife(s: LifeState) { state = s; skew = s.now - Date.now(); emit(); }
/** Giờ server ước lượng: mọi máy thấy cùng một bầu trời. */
export const lifeNow = () => Date.now() + skew;

async function loadWorld() {
  if (world) return;
  loading ??= api<LifeWorld>("/api/life/world").then((w) => { world = { words: new Map(w.words.map((x) => [x.word, x])), places: w.places }; emit(); }).finally(() => { loading = null; });
  await loading;
}

// gom các lần chạm liên tiếp thành một request
let queue: { place: string; words: Set<string> } | null = null, timer: ReturnType<typeof setTimeout> | null = null;
function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  const q = queue; queue = null;
  if (q?.words.size) void api<LifeState>("/api/life/touch", "POST", { place: q.place, words: [...q.words].slice(0, 10) }).then(putLife, () => {});
}

export interface Life {
  on: boolean;
  state: LifeState | null;
  words: ReadonlyMap<string, LifeWord>;
  places: Record<string, string[]>;
  touch: (place: string, word: string) => void;
  read: (place: string, article: string) => Promise<void>;
  act: (id: string) => Promise<LifeState>;
  /** câu lệnh tiếng Anh Lucy vừa làm theo */
  command: (text: string) => Promise<LifeState>;
  claim: (b: { kind: "DAILY" } | { kind: "STAMP"; zone: string }) => Promise<ClaimResult>;
  reload: () => Promise<void>;
}
const NONE: ReadonlyMap<string, LifeWord> = new Map();

export function useLife(): Life {
  const { me } = useSession(), on = me.flags.life_enabled;
  if (owner !== me.id) { owner = me.id; state = null; queue = null; }
  const v = useSyncExternalStore(subscribe, () => version, () => 0);
  const reload = useCallback(async () => { putLife(await api<LifeState>("/api/life")); }, []);
  useEffect(() => { if (!on) return; void loadWorld().catch(() => {}); void reload().catch(() => {}); return flush; }, [on, reload, me.id]);
  return useMemo(() => ({
    on, state, words: world?.words ?? NONE, places: world?.places ?? {}, reload,
    touch: (place, word) => {
      if (!on) return;
      if (queue && queue.place !== place) flush();
      queue ??= { place, words: new Set() };
      queue.words.add(word.toLowerCase());
      if (timer) clearTimeout(timer);
      if (queue.words.size >= 10) flush(); else timer = setTimeout(flush, 900);
    },
    read: async (place, article) => { if (on) putLife(await api<LifeState>("/api/life/touch", "POST", { place, words: [], article })); },
    act: async (id) => { const s = await api<LifeState>("/api/life/act", "POST", { act: id, key: newKey() }); putLife(s); return s; },
    command: async (text) => { const s = await api<LifeState>("/api/life/command", "POST", { text, key: newKey() }); putLife(s); return s; },
    claim: async (b) => { const r = await api<ClaimResult>("/api/life/claim", "POST", b); putLife(r.state); return r; },
  }), [on, reload, v]);
}

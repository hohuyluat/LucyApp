"use client";
import { useSyncExternalStore } from "react";
import { doCommand, NEW_HOME, settle, type Act, type Command, type Did, type Env, type Home } from "@lucy/game-engine";
import { lasts, STAYS, touchAt } from "@/components/three/acting";

/**
 * Căn nhà đang sống: hàng đợi lệnh, việc Lucy đang diễn và trạng thái đồ đạc (chỉ trong phiên, không lưu DB).
 * `home` = kết quả của lệnh (đổi ngay); `shown` = những gì mắt thấy: chỉ đổi khi Lucy đi tới nơi và chạm vào đồ vật.
 */
export interface Play { n: number; cmd: Command; did: Did; /** món đang ăn/uống/nấu */ food: string[]; /** từ bàn (đã bày) hay cầm tay */ from: "hand" | "table" }
export interface HouseState {
  home: Home; shown: Home; play: Play | null;
  /** đã tới nơi và đang làm */ on: boolean;
  /** việc ngắn đã xong */ over: boolean;
  queue: Command[];
  /** đồ vật vừa nhắc tới, để hiểu "eat it" */ it: string | null;
  /** việc đang làm dở lâu dài (xem ti vi, đọc sách…): gật đầu, đổi kênh, ăn vặt xong thì làm tiếp */ stay: { act: Act; line: string } | null;
}
const FRESH: HouseState = { home: NEW_HOME, shown: NEW_HOME, play: null, on: false, over: true, queue: [], it: null, stay: null };
let s: HouseState = FRESH, owner = "", n = 0, scene = 0, hurry = false, env: () => Env = () => ({ needs: { energy: 80, food: 80, hygiene: 80, fun: 80 }, hour: 12, weather: "SUNNY" });
let timers: ReturnType<typeof setTimeout>[] = [];
const listeners = new Set<() => void>(), onPlay = new Set<(p: Play) => void>();
const set = (o: Partial<HouseState>) => { s = { ...s, ...o }; listeners.forEach((l) => l()); };
const later = (f: () => void, sec: number) => { timers.push(setTimeout(f, sec * 1000)); };
const stopTimers = () => { timers.forEach(clearTimeout); timers = []; };
/** Lệnh có làm đồ đạc đổi khác không (đi tới nơi mới đổi được, nên không bỏ dở giữa đường). */
const LASTING = ["tv", "channel", "volume", "radio", "lamp", "window", "refrigerator", "box", "door", "hand", "table", "meal"] as const;
const changes = (a: Home, b: Home) => LASTING.some((k) => a[k] !== b[k]);
/** Còn làm tiếp việc dở được không: vẫn ngồi chỗ cũ, ti vi/đài vẫn bật. */
const stillOn = (h: Home, stay: HouseState["stay"], seat: string | null) => !!stay && h.seat === seat && (stay.act !== "watch" || h.tv) && (stay.act !== "listen" || h.radio) && h.asleep === (stay.act === "sleep");

function next() { const [c, ...rest] = s.queue; hurry = false; if (!c) return false; set({ queue: rest }); begin(c); return true; }
function begin(cmd: Command, did: Did = doCommand(s.home, cmd, env())) {
  stopTimers();
  const was = s.home, x = cmd.x ?? "", stay = stillOn(did.home, s.stay, was.seat) && did.home.posture === was.posture ? s.stay : null;
  // món ăn/bữa ăn nhìn từ trước khi ăn: sau lệnh thì bàn và tay đã trống
  const food = cmd.id === "MEAL" ? was.table.map((t) => t.w) : cmd.id === "PREPARE" ? did.home.table.map((t) => t.w) : ["EAT", "DRINK", "COOK", "MAKE"].includes(cmd.id) ? [x] : [];
  const play: Play = { n: ++n, cmd, did, food, from: cmd.id === "MEAL" || (was.hand?.w !== x && was.table.some((t) => t.w === x)) ? "table" : "hand" };
  set({ home: did.home, shown: was, play, on: false, over: false, it: cmd.x && !["breakfast", "lunch", "dinner"].includes(cmd.x) ? cmd.x : s.it, stay, ...(did.ok ? {} : { queue: [] }) });
  onPlay.forEach((f) => f(play));
  // bản 2D không có cảnh để đi tới nơi; cảnh 3D bị treo thì cũng không kẹt mãi
  if (!scene) arrived(play.n); else later(() => arrived(play.n), 16);
}
/** Cảnh 3D báo Lucy đã tới nơi và bắt đầu làm. */
export function arrived(k: number) {
  const p = s.play; if (!p || p.n !== k || s.on) return;
  stopTimers();
  const a = p.did.act, meal = p.cmd.id === "MEAL" ? 4.6 : 0, stays = p.did.ok && STAYS.has(a);
  set({ on: true, stay: stays ? (["idle", "sit", "lie"].includes(a) ? null : { act: a, line: p.did.home.doing }) : s.stay });
  later(() => { set({ shown: s.home }); if (hurry) later(next, 0.25); }, touchAt(a));
  later(() => {
    if (!stays) { const h = settle(s.home), home = s.stay ? { ...h, doing: s.stay.line } : h; set({ home, shown: home, over: true }); }
    next();
  }, lasts(a) + meal);
}
/** Ra lệnh: làm ngay lệnh đầu, các lệnh sau xếp hàng. Đang dở tay với đồ vật thì làm nốt rồi mới sang lệnh mới. */
export function order(cmds: readonly Command[]): void {
  if (!cmds.length) return;
  set({ queue: [...cmds] });
  if (s.play && !s.over && changes(s.shown, s.home)) { hurry = true; return; }
  next();
}
/** Phản ứng khi chưa hiểu câu (nghiêng đầu, lắc đầu): không đổi gì trong nhà. Đang dở tay hoặc đang ngủ thì thôi. */
export function react(act: Act, line: string): void {
  if (s.play && !s.over && changes(s.shown, s.home)) return;
  const zzz = s.home.asleep, say = zzz ? "Zzz…" : line;
  set({ queue: [] }); begin({ id: "HUH", x: null, say: "", ing: say, words: [], effect: {} }, { ok: false, home: s.home, line: say, need: null, act: zzz ? "sleep" : act, go: null });
}
/** Có cảnh 3D đang diễn; trả về hàm gỡ. */
export function attachScene(): () => void { scene++; return () => { scene--; if (!scene && s.play && !s.on) arrived(s.play.n); }; }
export function onCommand(f: (p: Play) => void): () => void { onPlay.add(f); return () => { onPlay.delete(f); }; }
/** Thôi việc đang làm, đứng dậy (để ra nói chuyện với Mom); đồ đạc và món đang bày giữ nguyên. */
export function rise(o: Partial<Home> = {}): void { stopTimers(); hurry = false; const home: Home = { ...settle({ ...s.home, posture: "STAND", seat: null, asleep: false }), ...o }; set({ queue: [], play: null, on: false, over: true, stay: null, home, shown: home }); }
/** Rời nhà: đóng cửa lại. */
export const leaveHouse = (): void => rise({ door: false });

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
/** `now` = đọc nhu cầu, giờ, thời tiết đúng lúc ra lệnh. */
export function useHouse(user: string, now: () => Env): HouseState {
  if (owner !== user) { owner = user; s = FRESH; stopTimers(); }
  env = now;
  return useSyncExternalStore(subscribe, () => s, () => FRESH);
}
/** Việc Lucy đang diễn lúc này. */
export const actNow = (h: HouseState): Act => (h.play && !h.over ? h.play.did.act : h.stay?.act ?? "idle");

"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { afterWords, COMMANDS, doCommand, feelingOf, FULL_NEEDS, gameClock, keyOf, nextStep, parseCommands, replyTo, suggest, weatherAt, type Command, type Env, type Feeling, type Parsed } from "@lucy/game-engine";
import { t } from "@/i18n";
import { useSession } from "@/components/SessionProvider";
import { STAYS } from "@/components/three/acting";
import { ApiError } from "./api";
import { leaveHouse, onCommand, order, react, useHouse, type HouseState } from "./home-store";
import { speak } from "./speech";
import { named } from "./style";
import { useHouseSound } from "./use-house-sound";
import { lifeNow, type Life } from "./use-life";

export type Heard = { ok: Extract<Parsed, { kind: "OK" }>[]; huh: Exclude<Parsed, { kind: "OK" }> | null };
export interface Lucy {
  house: HouseState; feel: Feeling;
  /** câu Lucy vừa nói; `bubble` = còn hiện trên đầu Lucy hay không */ line: string; bubble: boolean;
  /** câu phải ra lệnh trước thì việc vừa rồi mới làm được */ need: Command | null;
  ideas: Command[]; note: string;
  /** hiểu câu và cho Lucy làm; null = chưa gõ gì */ tell: (text: string) => Heard | null;
  /** trả lời thử thách: đúng thì Lucy làm luôn việc đó (làm được thì làm, không thì gật đầu), sai thì lắc đầu và đọc câu đúng */ answer: (cmd: Command, right: boolean) => void;
}
const SAY = new Map(COMMANDS.map((c) => [c.say, c]));
const envOf = (life: Life): Env => ({ needs: life.state?.needs ?? FULL_NEEDS, hour: gameClock(lifeNow()).hour, weather: weatherAt(lifeNow()) });
const BUBBLE_MS = 6_500, IDLE_MS = 24_000;

/** Lucy trong nhà: nghe lệnh tiếng Anh, làm theo, đáp lại, và nói mình đang thấy thế nào. `quiet` = đang ở mục khác (nói chuyện), Lucy không tự lên tiếng. */
export function useLucy(life: Life, o: { quiet: boolean; onTalk: () => void }): Lucy {
  const { me } = useSession(), ref = useRef({ life, ...o }); ref.current = { life, ...o };
  const house = useHouse(me.id, () => envOf(ref.current.life));
  useHouseSound(house, me.settings.sfx);
  useEffect(() => leaveHouse, []);
  const want = feelingOf(life.state?.needs ?? FULL_NEEDS, house.home), [feel, setFeel] = useState(want);
  const [said, setSaid] = useState({ line: "", n: 0 }), [bubble, setBubble] = useState(false), [need, setNeed] = useState<Command | null>(null), [wish, setWish] = useState<Command | null>(null), [turn, setTurn] = useState(0), [note, setNote] = useState("");
  const say = useCallback((raw: string, aloud = true) => { const line = named(raw); setSaid((s) => ({ line, n: s.n + 1 })); if (aloud) speak(line); }, []);
  useEffect(() => { if (!said.n) return; setBubble(true); const id = setTimeout(() => setBubble(false), BUBBLE_MS); return () => clearTimeout(id); }, [said.n]);

  // tâm trạng đổi SAU khi làm xong việc, không đổi ngay lúc vừa ra lệnh
  const waiting = !!house.play && !house.over && !house.on;
  useEffect(() => { if (waiting) return; const id = setTimeout(() => setFeel(want), house.play && !house.over ? 3_500 : 0); return () => clearTimeout(id); }, [want.id, waiting, house.over]); // eslint-disable-line react-hooks/exhaustive-deps

  // vào nhà: chào và nói mình đang thấy thế nào
  const greeted = useRef(false);
  useEffect(() => { if (!life.state || greeted.current) return; greeted.current = true; const h = gameClock(lifeNow()).hour; say(`${h >= 5 && h < 12 ? "Good morning!" : h >= 18 || h < 5 ? "Good evening!" : "Hello!"} ${feelingOf(life.state.needs).say}`, false); }, [life.state, say]);

  const before = useRef(want.id), last = useRef(0);
  useEffect(() => onCommand((p) => {
    const { life } = ref.current;
    last.current = Date.now(); setNote(""); say(p.did.line);
    if (p.cmd.id === "HUH") return;
    setTurn((n) => n + 1);
    const first = p.did.need ? SAY.get(p.did.need) ?? null : null;
    setNeed(first);
    if (!p.did.ok) { if (first) setWish(p.cmd); return; }
    setWish((w) => (w && keyOf(w) === keyOf(p.cmd) ? null : w));
    const f = feelingOf(life.state?.needs ?? FULL_NEEDS, p.did.home); before.current = f.id;
    if (f.word && ["HOW", "LOOK"].includes(p.cmd.id) && p.did.line.includes(f.say)) life.touch("HOME", f.word);
    void life.command(p.cmd.say).catch((e) => setNote(e instanceof ApiError ? e.message : t("common.network_error")));
    if (p.cmd.id === "TALK") setTimeout(() => ref.current.onTalk(), 1_400);
  }), [say]);

  // làm xong thì nói mình thấy khác đi thế nào ("I'm full.", "I'm happy!")
  const p = house.play, act = p?.did.act, settled = !!p && p.did.ok && p.cmd.id !== "HUH" && !house.queue.length && (house.over || (house.on && !!act && STAYS.has(act) && act !== "sleep"));
  useEffect(() => {
    if (!settled || !p) return;
    const id = setTimeout(() => {
      const { life, quiet } = ref.current, a = quiet ? null : afterWords(p.cmd, before.current, life.state?.needs ?? FULL_NEEDS, house.home);
      if (!a) return;
      last.current = Date.now(); say(a.say); if (a.word) life.touch("HOME", a.word);
    }, house.over ? 500 : 5_000);
    return () => clearTimeout(id);
  }, [settled, p?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // để yên một lúc thì Lucy tự nhắc (chỉ hiện chữ, không đọc to)
  useEffect(() => {
    const id = setInterval(() => {
      const h = ref.current; if (h.quiet || document.hidden || Date.now() - last.current < IDLE_MS || !h.life.state) return;
      last.current = Date.now(); const s = stateRef.current; if (s.home.asleep || (s.play && !s.over && !s.on)) return;
      const f = feelingOf(h.life.state.needs, s.home); say(s.stay || f.id === "OK" ? s.home.doing : f.say, false);
    }, 4_000);
    return () => clearInterval(id);
  }, [say]);
  const stateRef = useRef(house); stateRef.current = house;

  const env = envOf(life), first = wish ? nextStep(house.home, wish, env) : null;
  const ideas = useMemo(() => { const list = suggest(house.home, env, 6, turn); return (first && !list.some((c) => c === first) ? [first, ...list] : first ? [first, ...list.filter((c) => c !== first)] : list).slice(0, 5); }, [house.home, turn, first, want.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const tell = useCallback((text: string): Heard | null => {
    const all = parseCommands(text, stateRef.current.it), ok = all.flatMap((r) => (r.kind === "OK" ? [r] : [])), huh = all.find((r): r is Exclude<Parsed, { kind: "OK" }> => r.kind !== "OK") ?? null;
    if (!ok.length && (!huh || huh.kind === "EMPTY")) return null;
    if (ok.length) order(ok.map((r) => r.cmd)); else { setNeed(null); react(huh!.kind === "CANNOT" ? "shake" : huh!.kind === "DONT" ? "nod" : "think", replyTo(huh!)); }
    return { ok, huh };
  }, []);
  const answer = useCallback((cmd: Command, right: boolean) => {
    if (!right) react("shake", cmd.say);
    // đi ngủ, ra ngoài, sang nói chuyện thì bỏ dở thử thách: chỉ gật đầu
    else if (["SLEEP", "OUT", "TALK"].includes(cmd.id) || !doCommand(stateRef.current.home, cmd, envOf(ref.current.life)).ok) react("nod", "Thank you!");
    else order([cmd]);
  }, []);
  return { house, feel, line: said.line, bubble, need: need && need !== wish ? need : null, ideas, note, tell, answer };
}
